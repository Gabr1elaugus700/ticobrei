import { prisma } from "./prisma";
import { enfileirarLote } from "./queue";

/**
 * Prepara um lote para ser retomado após uma interrupção.
 *
 * Itens que ficaram presos em "enviando" são ambíguos: não dá pra saber se
 * o WhatsApp chegou a sair antes da queda. Por segurança, viram "incerto"
 * (o operador decide reenviar ou não), em vez de reenviar às cegas e
 * arriscar duplicar o documento. Os "fila" seguem na fila e serão enviados
 * normalmente quando o lote for reprocessado.
 *
 * Retorna quantos itens viraram "incerto".
 */
export async function prepararRetomada(batchId: string): Promise<number> {
  const presos = await prisma.batchItem.findMany({
    where: { batchId, status: "enviando" },
    select: { id: true, contato: true, codCliente: true },
  });

  if (presos.length > 0) {
    await prisma.batchItem.updateMany({
      where: { batchId, status: "enviando" },
      data: {
        status: "incerto",
        erroMsg: "Envio interrompido — não foi possível confirmar se chegou.",
      },
    });
    await prisma.batchEvent.createMany({
      data: presos.map((i) => ({
        batchId,
        itemId: i.id,
        tipo: "item_incerto",
        mensagem: `Interrompido durante o envio para ${i.contato || i.codCliente} — marcado para revisão.`,
      })),
    });
  }

  await prisma.batchEvent.create({
    data: {
      batchId,
      tipo: "lote_interrompido",
      mensagem: `Lote interrompido. ${presos.length} item(ns) em revisão; os demais pendentes seguem na fila.`,
    },
  });

  return presos.length;
}

/**
 * Recupera lotes órfãos no boot do worker: todo lote "enviando" de um tenant
 * com controle ligado foi deixado por um processo que caiu. Marca os itens
 * presos como "incerto" e reenfileira — o processamento continua do ponto
 * onde parou (os "enviado" são pulados).
 */
export async function recuperarLotesOrfaos(): Promise<void> {
  const orfaos = await prisma.sendBatch.findMany({
    where: { status: "enviando", tenant: { controleLote: true } },
    select: { id: true },
  });

  if (orfaos.length === 0) return;

  console.log(`[recuperação] ${orfaos.length} lote(s) órfão(s) encontrado(s) — retomando`);
  for (const lote of orfaos) {
    try {
      const incertos = await prepararRetomada(lote.id);
      await enfileirarLote(lote.id);
      console.log(
        `[recuperação] lote ${lote.id} reenfileirado (${incertos} item(ns) incerto(s))`
      );
    } catch (e) {
      console.error(`[recuperação] falha ao retomar lote ${lote.id}:`, e);
    }
  }
}
