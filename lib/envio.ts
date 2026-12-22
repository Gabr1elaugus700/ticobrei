import { prisma } from "./prisma";
import { log } from "./log";
import { credenciaisOmie, credenciaisEvolution } from "./creds";
import { obterBoleto, obterPix } from "./omie";
import { enviarTexto, enviarDocumento } from "./evolution";
import { formatNumero } from "./format";
import { runExclusive } from "./mutex";

const DELAY_MIN_S = 5;
const DELAY_MAX_S = 60;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function delayAleatorioMs(): number {
  const s =
    Math.floor(Math.random() * (DELAY_MAX_S - DELAY_MIN_S + 1)) + DELAY_MIN_S;
  return s * 1000;
}

function renderTemplate(
  tpl: string,
  dados: { contato: string; valor: number; vencimento: string }
): string {
  return tpl
    .replaceAll("{contato}", dados.contato)
    .replaceAll("{valor}", formatNumero(dados.valor))
    .replaceAll("{vencimento}", dados.vencimento);
}

/**
 * Grava um evento no registro de log do lote. Só registra quando o tenant
 * tem o controle de lote ligado (por ora, só a Orien) — assim os demais
 * tenants seguem com o comportamento simples de antes.
 */
async function logEvento(
  controle: boolean,
  batchId: string,
  tipo: string,
  mensagem?: string | null,
  itemId?: string | null
): Promise<void> {
  if (!controle) return;
  try {
    await prisma.batchEvent.create({
      data: { batchId, tipo, mensagem: mensagem ?? null, itemId: itemId ?? null },
    });
  } catch (e) {
    // Log nunca pode derrubar o envio.
    log.warn({ err: e, batchId, tipo }, "falha ao gravar evento do lote");
  }
}

/**
 * Processa um lote: para cada item ainda não enviado, busca o link do
 * documento na Omie (boleto ou PIX), envia pela Evolution (documento +
 * mensagem) e atualiza o status. Aplica delay anti-bloqueio entre itens.
 *
 * Idempotente e retomável: só processa itens em "fila" (ou presos em
 * "enviando"); "enviado", "erro" e "incerto" são preservados. Com o
 * controle de lote ligado, registra início/heartbeat/eventos/fim para
 * permitir auditoria e retomada a partir do ponto onde parou.
 */
export async function processarLote(batchId: string): Promise<void> {
  const batch = await prisma.sendBatch.findUnique({
    where: { id: batchId },
    include: { tenant: true, itens: true },
  });
  if (!batch) {
    log.warn({ batchId }, "lote não encontrado");
    return;
  }

  const controle = batch.tenant.controleLote;
  const agora = new Date();

  // Primeiro início: snapshot do total buscado + marca de início.
  const primeiraVez = batch.iniciadoEm == null;
  await prisma.sendBatch.update({
    where: { id: batchId },
    data: {
      status: "enviando",
      ...(controle
        ? {
            heartbeatEm: agora,
            ...(primeiraVez
              ? { iniciadoEm: agora, totalItens: batch.itens.length }
              : {}),
          }
        : {}),
    },
  });
  if (controle) {
    await logEvento(
      controle,
      batchId,
      primeiraVez ? "lote_iniciado" : "lote_retomado",
      primeiraVez
        ? `Disparo iniciado: ${batch.itens.length} item(ns) no lote.`
        : "Disparo retomado — continuando os itens pendentes."
    );
  }

  const omie = credenciaisOmie(batch.tenant);
  const evo = credenciaisEvolution(batch.tenant);
  const template = batch.tenant.mensagemTemplate;

  // Pendentes = quem ainda não foi: "fila" (ou algum preso em "enviando").
  // "enviado" já foi; "erro" e "incerto" aguardam decisão do operador.
  const pendentes = batch.itens.filter(
    (i) => i.status === "fila" || i.status === "enviando"
  );

  // Serializa os envios por instância Evolution: dois lotes na mesma
  // instância nunca enviam ao mesmo tempo; instâncias diferentes rodam
  // em paralelo.
  const instanceKey = `${evo.baseUrl}|${evo.instance}`;
  await runExclusive(instanceKey, async () => {
    for (let idx = 0; idx < pendentes.length; idx++) {
      const item = pendentes[idx];

      await prisma.batchItem.update({
        where: { id: item.id },
        data: { status: "enviando", tentativas: { increment: 1 } },
      });
      if (controle) {
        await prisma.sendBatch.update({
          where: { id: batchId },
          data: { heartbeatEm: new Date() },
        });
      }

      try {
        if (!item.numeroWhatsapp) {
          throw new Error("Cliente sem telefone cadastrado na Omie.");
        }

        const ehPix = item.tipoDoc.toUpperCase() === "PIX";
        const link = ehPix
          ? (await obterPix(item.codLancamento, omie)).cUrlPix
          : (await obterBoleto(item.codLancamento, omie)).cLinkBoleto;

        if (!link) {
          throw new Error(
            "Documento ainda não disponível na Omie (boleto/PIX não gerado)."
          );
        }

        const texto = renderTemplate(template, {
          contato: item.contato ?? "",
          valor: Number(item.valor),
          vencimento: item.vencimento,
        });

        await enviarDocumento(
          evo,
          item.numeroWhatsapp,
          link,
          ehPix ? "PIX.pdf" : "Boleto.pdf"
        );
        await enviarTexto(evo, item.numeroWhatsapp, texto);

        await prisma.batchItem.update({
          where: { id: item.id },
          data: { status: "enviado", enviadoEm: new Date(), erroMsg: null },
        });
        await logEvento(
          controle,
          batchId,
          "item_enviado",
          `Enviado para ${item.contato || item.codCliente} (${item.numeroWhatsapp}).`,
          item.id
        );
      } catch (e) {
        const msg = (e instanceof Error ? e.message : "Erro desconhecido").slice(
          0,
          500
        );
        await prisma.batchItem.update({
          where: { id: item.id },
          data: { status: "erro", erroMsg: msg },
        });
        log.warn(
          { err: e, tenantId: batch.tenantId, batchId, itemId: item.id },
          "falha ao enviar item"
        );
        await logEvento(
          controle,
          batchId,
          "item_erro",
          `Falha com ${item.contato || item.codCliente}: ${msg}`,
          item.id
        );
      }

      // Delay anti-bloqueio entre envios (não após o último).
      if (idx < pendentes.length - 1) {
        await sleep(delayAleatorioMs());
      }
    }
  });

  await prisma.sendBatch.update({
    where: { id: batchId },
    data: {
      status: "concluido",
      ...(controle ? { concluidoEm: new Date() } : {}),
    },
  });
  await logEvento(controle, batchId, "lote_concluido", "Disparo concluído.");
}
