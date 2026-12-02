import "dotenv/config";
import { getBoss, QUEUE_LOTE } from "../lib/queue";
import { processarLote } from "../lib/envio";

/**
 * Worker de envio. Roda como processo separado (PM2), ao lado do Next.
 * Consome a fila de lotes e processa cada um item a item (Omie -> Evolution),
 * com delay anti-bloqueio. A lógica fica em lib/envio.ts.
 */
async function main() {
  const boss = await getBoss();
  await boss.createQueue(QUEUE_LOTE);

  console.log(`[worker] online — ouvindo a fila "${QUEUE_LOTE}"`);

  await boss.work(QUEUE_LOTE, async (jobs) => {
    for (const job of jobs) {
      const { batchId } = job.data as { batchId: string };
      console.log(`[worker] processando lote ${batchId}`);
      await processarLote(batchId);
      console.log(`[worker] lote ${batchId} finalizado`);
    }
  });
}

main().catch((err) => {
  console.error("[worker] erro fatal:", err);
  process.exit(1);
});
