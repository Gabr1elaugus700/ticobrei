import "dotenv/config";
import { getBoss, QUEUE_LOTE, QUEUE_ONBOARDING } from "../lib/queue";
import { processarLote } from "../lib/envio";
import { recuperarLotesOrfaos } from "../lib/recuperacao";
import { avancarOnboarding, recuperarOnboardingsOrfaos } from "../lib/onboarding/processo";

/**
 * Worker de envio. Roda como processo separado (PM2), ao lado do Next.
 * Consome a fila de lotes e processa cada um item a item (Omie -> Evolution),
 * com delay anti-bloqueio. A lógica fica em lib/envio.ts.
 */
async function main() {
  const boss = await getBoss();
  await boss.createQueue(QUEUE_LOTE);
  await boss.createQueue(QUEUE_ONBOARDING);

  // Recupera lotes/onboardings deixados a meio por um processo que caiu:
  // reenfileira para continuar do ponto onde parou.
  await recuperarLotesOrfaos().catch((e) =>
    console.error("[worker] recuperação de lotes falhou:", e)
  );
  await recuperarOnboardingsOrfaos().catch((e) =>
    console.error("[worker] recuperação de onboardings falhou:", e)
  );

  console.log(
    `[worker] online — ouvindo "${QUEUE_LOTE}" e "${QUEUE_ONBOARDING}"`
  );

  // batchSize > 1: lotes de instâncias diferentes rodam em paralelo.
  // A serialização por instância Evolution é feita dentro de processarLote.
  await boss.work(QUEUE_LOTE, { batchSize: 10 }, async (jobs) => {
    await Promise.all(
      jobs.map(async (job) => {
        const { batchId } = job.data as { batchId: string };
        console.log(`[worker] processando lote ${batchId}`);
        try {
          await processarLote(batchId);
          console.log(`[worker] lote ${batchId} finalizado`);
        } catch (e) {
          console.error(`[worker] lote ${batchId} falhou:`, e);
        }
      })
    );
  });

  // Onboarding: cada passo é curto; processa em paralelo. A idempotência por
  // passo (ids/chaves gravados) protege contra reprocessamento.
  await boss.work(QUEUE_ONBOARDING, { batchSize: 5 }, async (jobs) => {
    await Promise.all(
      jobs.map(async (job) => {
        const { onboardingId } = job.data as { onboardingId: string };
        console.log(`[worker] avançando onboarding ${onboardingId}`);
        try {
          await avancarOnboarding(onboardingId);
          console.log(`[worker] onboarding ${onboardingId} processado`);
        } catch (e) {
          console.error(`[worker] onboarding ${onboardingId} falhou:`, e);
        }
      })
    );
  });
}

main().catch((err) => {
  console.error("[worker] erro fatal:", err);
  process.exit(1);
});
