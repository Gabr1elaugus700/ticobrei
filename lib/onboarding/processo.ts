import type { Onboarding, Tenant } from "@prisma/client";
import { prisma } from "../prisma";
import { log } from "../log";
import { runExclusive } from "../mutex";
import { enfileirarOnboarding } from "../queue";
import { credenciaisOmie, credenciaisClicksign } from "../creds";
import {
  ClicksignError,
  criarEnvelope,
  adicionarDocumento,
  adicionarSignatario,
  criarRequisitos,
  ativarEnvelope,
  notificarEnvelope,
  baixarPdfAssinado,
  normalizarTelefone,
} from "../clicksign";
import {
  OmieError,
  montarUpsertClienteParam,
  upsertCliente,
  montarIncluirContratoParam,
  incluirContrato,
  ativarContrato,
  type MoldeContrato,
} from "../omie";
import { montarHtmlContrato, type DadosContrato } from "../contrato/template";
import { gerarPdfContrato } from "../contrato/pdf";
import { iniciarMigracao } from "../migracao/envio";
import { logEventoOnboarding } from "./evento";
import { storage, contratoKey, assinadoKey } from "../storage";
import {
  EST,
  PASSO,
  estadoErro,
  ORFAOS_RETOMAVEIS,
  type Passo,
} from "./status";

/**
 * Motor retomável do onboarding (spec §4). `avancarOnboarding` olha o status e
 * roda o próximo passo; cada passo é idempotente (pula o que já tem id/chave) e,
 * ao falhar, deixa o onboarding em `erro_<passo>` para ser retomado sem
 * duplicar cliente/contrato/envelope (RF-12/13/14/24/31). Espelha a filosofia
 * do SendBatch/BatchEvent.
 */

type OnbComTenant = Onboarding & { tenant: Tenant };

async function marcarErro(
  onboardingId: string,
  passo: Passo,
  e: unknown
): Promise<void> {
  const msg = (e instanceof Error ? e.message : "Erro desconhecido").slice(0, 500);
  const estado = estadoErro(passo);
  await prisma.onboarding.update({
    where: { id: onboardingId },
    data: { status: estado, erroMsg: msg },
  });
  await logEventoOnboarding(onboardingId, estado, msg);
  log.error({ err: e, onboardingId, estado }, "passo do onboarding falhou");
}

/** Roda uma ação do ClickSign tolerando conflitos de reexecução (retomada). */
async function tolerante(acao: () => Promise<void>): Promise<void> {
  try {
    await acao();
  } catch (e) {
    if (e instanceof ClicksignError) {
      log.warn({ err: e }, "passo ClickSign ignorado na retomada");
      return;
    }
    throw e;
  }
}

function dadosContratoDe(onb: Onboarding): DadosContrato {
  return {
    numero: onb.numero,
    razao: onb.razao,
    cnpj: onb.cnpj,
    logradouro: onb.logradouro,
    numeroEnd: onb.numeroEnd,
    complemento: onb.complemento,
    bairro: onb.bairro,
    cidade: onb.cidade,
    uf: onb.uf,
    cep: onb.cep,
    rep: onb.rep,
    cpf: onb.cpf,
    nacionalidade: onb.nacionalidade,
    profissao: onb.profissao,
    honorarios: Number(onb.honorarios),
    diaVencimento: onb.diaVencimento,
    local: onb.local,
    data: onb.dataAssinatura,
  };
}

// ---- Passo 1: gerar o PDF do contrato (RF-15/17) --------------------------

async function gerarContrato(onb: Onboarding): Promise<void> {
  if (!onb.pdfContratoKey) {
    const html = montarHtmlContrato(dadosContratoDe(onb));
    const pdf = await gerarPdfContrato(html);
    const key = contratoKey(onb.id);
    await storage.put(key, pdf, { tenantId: onb.tenantId });
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { pdfContratoKey: key },
    });
    await logEventoOnboarding(
      onb.id,
      "contrato_gerado",
      `PDF do contrato ${onb.numero} gerado.`
    );
  }
  await prisma.onboarding.update({
    where: { id: onb.id },
    data: { status: EST.contratoGerado, erroMsg: null },
  });
}

// ---- Passo 2: ClickSign (envelope → doc → signer → requisitos → ativar) ---

async function enviarParaClicksign(onb: OnbComTenant): Promise<void> {
  const creds = credenciaisClicksign(onb.tenant);

  // Reutiliza ids já gravados (idempotência / retomada — RF-24).
  let envId = onb.clicksignEnvelopeId;
  if (!envId) {
    envId = await criarEnvelope(creds, {
      nome: `Contrato ${onb.numero} - ${onb.razao}`,
      onboardingId: onb.id,
      tenantId: onb.tenantId,
    });
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { clicksignEnvelopeId: envId },
    });
    await logEventoOnboarding(onb.id, "envelope_criado", "Envelope ClickSign criado.");
  }

  let docId = onb.clicksignDocumentId;
  if (!docId) {
    const pdf = await storage.get(onb.pdfContratoKey ?? "");
    if (!pdf) throw new Error("PDF do contrato não encontrado no storage.");
    docId = await adicionarDocumento(creds, envId, {
      filename: `contrato-${onb.numero.replace(/\//g, "-")}.pdf`,
      pdfBase64: pdf.toString("base64"),
      onboardingId: onb.id,
      tenantId: onb.tenantId,
    });
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { clicksignDocumentId: docId },
    });
  }

  let sigId = onb.clicksignSignerId;
  if (!sigId) {
    sigId = await adicionarSignatario(creds, envId, {
      nome: onb.rep,
      email: onb.email,
      telefone: normalizarTelefone(onb.telefoneDdd, onb.telefoneNumero),
      cpf: onb.cpf,
    });
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { clicksignSignerId: sigId },
    });
  }

  // Requisitos e ativação toleram reexecução (podem já existir numa retomada).
  await tolerante(() => criarRequisitos(creds, envId!, docId!, sigId!));
  await tolerante(() => ativarEnvelope(creds, envId!));
  await notificarEnvelope(creds, envId);

  await prisma.onboarding.update({
    where: { id: onb.id },
    data: { status: EST.aguardandoAssinatura, erroMsg: null },
  });
  await logEventoOnboarding(
    onb.id,
    "enviado_assinatura",
    "Enviado para assinatura do cliente (WhatsApp + e-mail)."
  );
  await iniciarMigracao(onb);
}

// ---- Passo 3: pós-assinatura — baixar PDF + Omie (RF-27/28/29/30) ----------

async function processarPosAssinatura(onb0: OnbComTenant): Promise<void> {
  const tenant = onb0.tenant;
  let onb: Onboarding = onb0;

  // 3.1 — baixar e arquivar o PDF assinado (link expira em ~5 min).
  if (!onb.pdfAssinadoKey) {
    if (!onb.clicksignEnvelopeId || !onb.clicksignDocumentId) {
      throw new Error("Envelope/documento ClickSign ausente para baixar o PDF.");
    }
    const creds = credenciaisClicksign(tenant);
    const pdf = await baixarPdfAssinado(
      creds,
      onb.clicksignEnvelopeId,
      onb.clicksignDocumentId
    );
    const key = assinadoKey(onb.id);
    await storage.put(key, pdf, { tenantId: onb.tenantId });
    onb = await prisma.onboarding.update({
      where: { id: onb.id },
      data: { pdfAssinadoKey: key },
    });
    await logEventoOnboarding(onb.id, "pdf_arquivado", "PDF assinado arquivado.");
  }

  const omie = credenciaisOmie(tenant);

  // 3.2 — UpsertCliente (idempotente por codigo_cliente_integracao = id).
  let codCliente = onb.codigoClienteOmie;
  if (!codCliente) {
    codCliente = await upsertCliente(
      omie,
      montarUpsertClienteParam({
        onboardingId: onb.id,
        razao: onb.razao,
        cnpj: onb.cnpj,
        email: onb.email,
        telefoneDdd: onb.telefoneDdd,
        telefoneNumero: onb.telefoneNumero,
        logradouro: onb.logradouro,
        numeroEnd: onb.numeroEnd,
        complemento: onb.complemento,
        bairro: onb.bairro,
        cidade: onb.cidade,
        uf: onb.uf,
        cep: onb.cep,
      })
    );
    onb = await prisma.onboarding.update({
      where: { id: onb.id },
      data: { codigoClienteOmie: codCliente },
    });
    await logEventoOnboarding(
      onb.id,
      "cliente_omie",
      `Cliente criado/atualizado na Omie (${codCliente}).`
    );
  }

  // 3.3 — IncluirContrato (idempotente por nCodContratoOmie).
  let nCodCtr = onb.nCodContratoOmie;
  if (!nCodCtr) {
    const molde: MoldeContrato = {
      codServico: tenant.omieContratoCodServico,
      contaCorrente: tenant.omieContratoContaCorrente,
      categoria: tenant.omieContratoCategoria,
      tipoVencimento: tenant.omieContratoTipoVencimento,
    };
    nCodCtr = await incluirContrato(
      omie,
      montarIncluirContratoParam({
        onboardingId: onb.id,
        codigoClienteOmie: codCliente,
        numero: onb.numero,
        honorarios: Number(onb.honorarios),
        diaVencimento: onb.diaVencimento,
        dataAssinatura: onb.dataAssinatura,
        molde,
      })
    );
    onb = await prisma.onboarding.update({
      where: { id: onb.id },
      data: { nCodContratoOmie: nCodCtr },
    });
    await logEventoOnboarding(
      onb.id,
      "contrato_omie",
      `Contrato de serviço criado na Omie (${nCodCtr}).`
    );
  }

  // 3.4 — ativar o contrato (tolerante: reativar não deve quebrar a retomada).
  try {
    await ativarContrato(omie, nCodCtr);
  } catch (e) {
    if (!(e instanceof OmieError)) throw e;
    log.warn(
      { err: e, onboardingId: onb.id },
      "ativarContrato tolerado na retomada"
    );
  }

  // Omie concluída (cliente + contrato criados e ativados): checkpoint
  // retomável antes da finalização — spec §4: assinado → omie_ok → concluido.
  await prisma.onboarding.update({
    where: { id: onb.id },
    data: { status: EST.omieOk, erroMsg: null },
  });
  await logEventoOnboarding(
    onb.id,
    EST.omieOk,
    "Cliente e contrato de serviço criados e ativados na Omie."
  );
}

// ---- Passo 4: finalizar (omie_ok → concluido) -----------------------------

/**
 * Fecha o onboarding depois que a Omie confirmou (spec §4). Passo próprio e
 * retomável: se o processo cair entre `omie_ok` e `concluido`, a retomada
 * finaliza sem repetir nenhuma chamada externa. Em v1 não há trabalho extra
 * aqui (anexar o PDF de volta na Omie está fora de escopo).
 */
async function finalizarOnboarding(onb: Onboarding): Promise<void> {
  await prisma.onboarding.update({
    where: { id: onb.id },
    data: { status: EST.concluido, erroMsg: null },
  });
  await logEventoOnboarding(onb.id, EST.concluido, "Onboarding concluído.");
}

// ---- Orquestração ---------------------------------------------------------

/**
 * Avança o onboarding a partir do status atual. Chamado pelo worker ao criar
 * o onboarding (gera PDF + ClickSign), pelo webhook (status `assinado` → Omie)
 * e na retomada (reexecuta só o passo que falhou).
 *
 * Um onboarding por vez: jobs repetidos (ex.: o da criação e o da recuperação
 * no boot) criariam dois envelopes. `statusEsperado` é o status de quando o job
 * foi enfileirado; se já mudou, outro job cuidou dele. Jobs antigos não o têm.
 */
export async function avancarOnboarding(id: string, statusEsperado?: string): Promise<void> {
  await runExclusive(`onboarding:${id}`, () => avancar(id, statusEsperado));
}

async function avancar(id: string, statusEsperado?: string): Promise<void> {
  let onb = await prisma.onboarding.findUnique({
    where: { id },
    include: { tenant: true },
  });
  if (!onb) {
    log.warn({ onboardingId: id }, "onboarding não encontrado");
    return;
  }
  if (statusEsperado && onb.status !== statusEsperado) {
    log.info({ onboardingId: id, statusEsperado, status: onb.status }, "job repetido ignorado");
    return;
  }

  // Passo 1 — gerar o PDF.
  if (onb.status === EST.rascunho || onb.status === EST.erroContrato) {
    try {
      await gerarContrato(onb);
    } catch (e) {
      await marcarErro(id, PASSO.contrato, e);
      return;
    }
    const recarregado = await prisma.onboarding.findUnique({
      where: { id },
      include: { tenant: true },
    });
    if (!recarregado) return;
    onb = recarregado;
  }

  // Passo 2 — ClickSign (depois aguarda o webhook).
  if (onb.status === EST.contratoGerado || onb.status === EST.erroClicksign) {
    try {
      await enviarParaClicksign(onb);
    } catch (e) {
      await marcarErro(id, PASSO.clicksign, e);
    }
    return;
  }

  // Passo 3 — pós-assinatura (Omie) → omie_ok.
  if (onb.status === EST.assinado || onb.status === EST.erroOmie) {
    try {
      await processarPosAssinatura(onb);
    } catch (e) {
      await marcarErro(id, PASSO.omie, e);
      return;
    }
    const recarregado = await prisma.onboarding.findUnique({
      where: { id },
      include: { tenant: true },
    });
    if (!recarregado) return;
    onb = recarregado;
  }

  // Passo 4 — finalizar (omie_ok → concluido), encadeado após o passo 3 e
  // também alcançável sozinho numa retomada que caiu nesse checkpoint.
  if (onb.status === EST.omieOk) {
    await finalizarOnboarding(onb);
  }

  // aguardando_assinatura | concluido | erro_assinatura: nada a fazer aqui.
}

/**
 * Recupera onboardings deixados a meio por um processo que caiu (boot do
 * worker): reenfileira os que têm passo pendente. Idempotente — passos já
 * concluídos são pulados. `aguardando_assinatura` não entra (espera o webhook).
 */
export async function recuperarOnboardingsOrfaos(): Promise<void> {
  const presos = await prisma.onboarding.findMany({
    where: { status: { in: [...ORFAOS_RETOMAVEIS] } },
    select: { id: true, status: true },
  });
  if (presos.length === 0) return;

  log.info({ total: presos.length }, "retomando onboardings pendentes");
  for (const o of presos) {
    try {
      await enfileirarOnboarding(o.id, o.status);
    } catch (e) {
      log.error({ err: e, onboardingId: o.id }, "falha ao reenfileirar onboarding");
    }
  }
}
