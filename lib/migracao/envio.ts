import type { Onboarding, Tenant } from "@prisma/client";
import { prisma } from "../prisma";
import { log } from "../log";
import { runExclusive } from "../mutex";
import { credenciaisEvolution, type EvolutionCreds } from "../creds";
import { enviarTexto, enviarPdf, EvolutionError } from "../evolution";
import { consultarStatus, normalizarNumero } from "../whatsapp";
import { enfileirarMigracao } from "../queue";
import { gerarPdfContrato } from "../contrato/pdf";
import { storage, termoKey, notificacaoKey } from "../storage";
import { logEventoOnboarding } from "../onboarding/evento";
import { EST } from "../onboarding/status";
import { MASCARAS } from "../mascaras";
import type { DadosMigracao } from "./dados";
import { MENSAGEM_MIGRACAO_PADRAO, montarMensagem } from "./mensagem";
import {
  montarHtmlNotificacao,
  montarHtmlTermo,
  PDF_NOTIFICACAO,
  PDF_TERMO,
  type DadosDocumentos,
} from "./documentos";
import { ENVIO, itensPendentes, type ItemMigracao } from "./status";

/**
 * Envio dos documentos da migração contábil pelo WhatsApp do escritório
 * (docs/specs/migracao-contabil.md). Corre à parte do contrato: uma falha aqui
 * nunca muda o status dele.
 */

/** Falha com mensagem própria para o operador; o detalhe técnico vai para o log. */
class FalhaEnvio extends Error {}

async function encerrar(
  id: string,
  status: typeof ENVIO.erro | typeof ENVIO.incerto,
  mensagem: string
): Promise<void> {
  await prisma.onboarding.update({
    where: { id },
    data: { migracaoStatus: status, migracaoErro: mensagem },
  });
  await logEventoOnboarding(id, `migracao_${status}`, `Migração contábil: ${mensagem}`);
}

/** Gera os PDFs que ainda não existem e grava as chaves. */
async function garantirPdfs(onb: Onboarding): Promise<{ termo: string; notificacao: string }> {
  const dados: DadosDocumentos = {
    ...(onb.trocaEscritorio as unknown as DadosMigracao),
    razao: onb.razao,
    cnpj: onb.cnpj,
    local: onb.local,
    data: onb.dataAssinatura,
  };
  const chaves = { termo: termoKey(onb.id), notificacao: notificacaoKey(onb.id) };
  if (!onb.pdfTermoKey) {
    const pdf = await gerarPdfContrato(montarHtmlTermo(dados), undefined, PDF_TERMO);
    await storage.put(chaves.termo, pdf, { tenantId: onb.tenantId });
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { pdfTermoKey: chaves.termo },
    });
  }
  if (!onb.pdfNotificacaoKey) {
    const pdf = await gerarPdfContrato(montarHtmlNotificacao(dados), undefined, PDF_NOTIFICACAO);
    await storage.put(chaves.notificacao, pdf, { tenantId: onb.tenantId });
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { pdfNotificacaoKey: chaves.notificacao },
    });
  }
  return chaves;
}

async function exigirConexao(creds: EvolutionCreds): Promise<void> {
  const status = await consultarStatus(creds).catch((e) => {
    throw new FalhaEnvio("o WhatsApp do escritório está indisponível.", { cause: e });
  });
  if (status !== "conectado") {
    throw new FalhaEnvio("o WhatsApp do escritório está desconectado.");
  }
}

function mensagemDaFalha(e: unknown): string {
  if (e instanceof FalhaEnvio) return e.message;
  if (e instanceof EvolutionError) {
    return e.numeroInexistente
      ? "o telefone do cliente não tem WhatsApp."
      : `o WhatsApp recusou o envio (HTTP ${e.status}).`;
  }
  return "falha inesperada no envio.";
}

/**
 * Processa o envio pendente de um onboarding. Só age em `pendente`, então um
 * job repetido na fila não envia de novo.
 */
export async function enviarMigracao(id: string): Promise<void> {
  const onb = await prisma.onboarding.findUnique({ where: { id }, include: { tenant: true } });
  if (!onb || onb.migracaoStatus !== ENVIO.pendente) return;

  let chaves: { termo: string; notificacao: string };
  try {
    chaves = await garantirPdfs(onb);
  } catch (e) {
    log.error({ err: e, onboardingId: id }, "falha ao gerar documentos da migração");
    await encerrar(id, ENVIO.erro, "não foi possível gerar os documentos.");
    return;
  }

  const evo = credenciaisEvolution(onb.tenant);
  // Mesma trava dos lotes: nunca dois envios ao mesmo tempo na mesma instância.
  await runExclusive(`${evo.baseUrl}|${evo.instance}`, () => enviarItens(onb, evo, chaves));
}

async function enviarItens(
  onb: Onboarding & { tenant: Tenant },
  evo: EvolutionCreds,
  chaves: { termo: string; notificacao: string }
): Promise<void> {
  const { id } = onb;
  const { count } = await prisma.onboarding.updateMany({
    where: { id, migracaoStatus: ENVIO.pendente },
    data: { migracaoStatus: ENVIO.enviando, migracaoErro: null },
  });
  if (count === 0) return;

  let atual: ItemMigracao | null = null;
  try {
    const numero = normalizarNumero(`${onb.telefoneDdd}${onb.telefoneNumero}`);
    if (!numero) throw new FalhaEnvio("o telefone do cliente é inválido.");
    await exigirConexao(evo);

    // Relido depois da espera na trava, para não repetir o que já saiu.
    const agora = await prisma.onboarding.findUniqueOrThrow({ where: { id } });
    for (const item of itensPendentes(agora)) {
      atual = item;
      await enviarItem(item, onb, evo, numero, chaves);
      await prisma.onboarding.update({ where: { id }, data: { [item.campo]: new Date() } });
    }

    await prisma.onboarding.update({ where: { id }, data: { migracaoStatus: ENVIO.enviado } });
    await logEventoOnboarding(
      id,
      "migracao_enviado",
      "Documentos da migração contábil enviados ao cliente pelo WhatsApp."
    );
  } catch (e) {
    log.error({ err: e, onboardingId: id, item: atual?.campo }, "envio da migração falhou");
    // Sem resposta da Evolution, o item pode ter chegado: o operador decide.
    if (atual && !(e instanceof FalhaEnvio) && !(e instanceof EvolutionError)) {
      await encerrar(id, ENVIO.incerto, `não foi possível confirmar o envio (${atual.nome}).`);
    } else {
      await encerrar(id, ENVIO.erro, mensagemDaFalha(e));
    }
  }
}

async function enviarItem(
  item: ItemMigracao,
  onb: Onboarding,
  evo: EvolutionCreds,
  numero: string,
  chaves: { termo: string; notificacao: string }
): Promise<void> {
  if (item.campo === "migracaoMensagemEm") {
    const m = onb.trocaEscritorio as unknown as DadosMigracao;
    const texto = montarMensagem(onb.migracaoMensagem ?? MENSAGEM_MIGRACAO_PADRAO, {
      representante: onb.rep,
      razao: onb.razao,
      anterior: m.anterior,
      contato: m.contato,
      telefone: MASCARAS.telefone(m.telefone),
    });
    await enviarTexto(evo, numero, texto, TEMPO_LIMITE_MS);
    return;
  }

  const ehTermo = item.campo === "migracaoTermoEm";
  const pdf = await storage.get(ehTermo ? chaves.termo : chaves.notificacao);
  if (!pdf) throw new FalhaEnvio(`o PDF não foi encontrado (${item.nome}).`);
  const arquivo = ehTermo ? "Termo_Transferencia.pdf" : "Notificacao_Encerramento.pdf";
  await enviarPdf(evo, numero, pdf, arquivo, TEMPO_LIMITE_MS);
}

const TEMPO_LIMITE_MS = 60_000;

/**
 * Enfileira o envio depois que o contrato seguiu para a ClickSign (R1). Nunca
 * lança: o contrato não pode falhar por causa da migração.
 */
export async function iniciarMigracao(
  onb: Pick<Onboarding, "id" | "migracaoStatus">
): Promise<void> {
  if (onb.migracaoStatus !== ENVIO.pendente) return;
  try {
    await enfileirarMigracao(onb.id);
  } catch (e) {
    log.error({ err: e, onboardingId: onb.id }, "falha ao enfileirar migração");
    await encerrar(onb.id, ENVIO.erro, "não foi possível iniciar o envio.").catch((err) =>
      log.error({ err, onboardingId: onb.id }, "falha ao registrar erro da migração")
    );
  }
}

/** Antes destes estados o contrato ainda não foi para a ClickSign. */
const ANTES_DA_CLICKSIGN = [
  EST.rascunho,
  EST.erroContrato,
  EST.contratoGerado,
  EST.erroClicksign,
];

/** Boot do worker: o que estava saindo vira "não confirmado"; o que esperava volta à fila. */
export async function recuperarMigracoes(): Promise<void> {
  const interrompidas = await prisma.onboarding.findMany({
    where: { migracaoStatus: ENVIO.enviando },
  });
  for (const o of interrompidas) {
    const item = itensPendentes(o)[0];
    await encerrar(
      o.id,
      ENVIO.incerto,
      `o envio foi interrompido e não foi possível confirmar se chegou${item ? ` (${item.nome})` : ""}.`
    );
  }

  const pendentes = await prisma.onboarding.findMany({
    where: { migracaoStatus: ENVIO.pendente, status: { notIn: ANTES_DA_CLICKSIGN } },
    select: { id: true, migracaoStatus: true },
  });
  for (const o of pendentes) await iniciarMigracao(o);
}
