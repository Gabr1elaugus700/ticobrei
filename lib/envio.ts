import { prisma } from "./prisma";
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
 * Processa um lote: para cada item ainda não enviado, busca o link do
 * documento na Omie (boleto ou PIX), envia pela Evolution (documento +
 * mensagem) e atualiza o status. Aplica delay anti-bloqueio entre itens.
 * Idempotente: itens já "enviado" são pulados (seguro em caso de retry).
 */
export async function processarLote(batchId: string): Promise<void> {
  const batch = await prisma.sendBatch.findUnique({
    where: { id: batchId },
    include: { tenant: true, itens: true },
  });
  if (!batch) {
    console.warn(`[envio] lote ${batchId} não encontrado`);
    return;
  }

  await prisma.sendBatch.update({
    where: { id: batchId },
    data: { status: "enviando" },
  });

  const omie = credenciaisOmie(batch.tenant);
  const evo = credenciaisEvolution(batch.tenant);
  const template = batch.tenant.mensagemTemplate;

  const pendentes = batch.itens.filter((i) => i.status !== "enviado");

  // Serializa os envios por instância Evolution: dois lotes na mesma
  // instância nunca enviam ao mesmo tempo; instâncias diferentes rodam
  // em paralelo.
  const instanceKey = `${evo.baseUrl}|${evo.instance}`;
  await runExclusive(instanceKey, async () => {
  for (let idx = 0; idx < pendentes.length; idx++) {
    const item = pendentes[idx];

    await prisma.batchItem.update({
      where: { id: item.id },
      data: { status: "enviando" },
    });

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
    } catch (e) {
      await prisma.batchItem.update({
        where: { id: item.id },
        data: {
          status: "erro",
          erroMsg: (e instanceof Error ? e.message : "Erro desconhecido").slice(
            0,
            500
          ),
        },
      });
    }

    // Delay anti-bloqueio entre envios (não após o último).
    if (idx < pendentes.length - 1) {
      await sleep(delayAleatorioMs());
    }
  }
  });

  await prisma.sendBatch.update({
    where: { id: batchId },
    data: { status: "concluido" },
  });
}
