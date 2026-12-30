import "dotenv/config";
import { getBoss, QUEUE_LOTE, QUEUE_MIGRACAO, QUEUE_ONBOARDING } from "../lib/queue";
import { log } from "../lib/log";
import { processarLote } from "../lib/envio";
import { recuperarLotesOrfaos } from "../lib/recuperacao";
import { enviarMigracao, recuperarMigracoes } from "../lib/migracao/envio";
import { avancarOnboarding, recuperarOnboardingsOrfaos } from "../lib/onboarding/processo";

/**
 * Worker de envio. Roda como processo separado (outro container), ao lado do Next.
 * Consome a fila de lotes e processa cada um item a item (Omie -> Evolution),
 * com delay anti-bloqueio. A lógica fica em lib/envio.ts.
 */
async function main() {
  const boss = await getBoss();
  await boss.createQueue(QUEUE_LOTE);
  await boss.createQueue(QUEUE_ONBOARDING);
  await boss.createQueue(QUEUE_MIGRACAO);

  // Recupera lotes/onboardings deixados a meio por um processo que caiu:
  // reenfileira para continuar do ponto onde parou.
  await recuperarLotesOrfaos().catch((e) =>
    log.error({ err: e }, "recuperação de lotes falhou")
  );
  await recuperarOnboardingsOrfaos().catch((e) =>
    log.error({ err: e }, "recuperação de onboardings falhou")
  );

  await recuperarMigracoes().catch((e) =>
    log.error({ err: e }, "recuperação de migrações falhou")
  );

  log.info({ filas: [QUEUE_LOTE, QUEUE_ONBOARDING, QUEUE_MIGRACAO] }, "worker online");

  // batchSize > 1: lotes de instâncias diferentes rodam em paralelo.
  // A serialização por instância Evolution é feita dentro de processarLote.
  await boss.work(QUEUE_LOTE, { batchSize: 10 }, async (jobs) => {
    await Promise.all(
      jobs.map(async (job) => {
        const { batchId } = job.data as { batchId: string };
        log.info({ batchId }, "processando lote");
        try {
          await processarLote(batchId);
          log.info({ batchId }, "lote finalizado");
        } catch (e) {
          log.error({ err: e, batchId }, "lote falhou");
        }
      })
    );
  });

  // Onboarding: cada passo é curto; processa em paralelo. A idempotência por
  // passo (ids/chaves gravados) protege contra reprocessamento.
  await boss.work(QUEUE_ONBOARDING, { batchSize: 5 }, async (jobs) => {
    await Promise.all(
      jobs.map(async (job) => {
        const { onboardingId, status } = job.data as { onboardingId: string; status?: string };
        log.info({ onboardingId }, "avançando onboarding");
        try {
          await avancarOnboarding(onboardingId, status);
          log.info({ onboardingId }, "onboarding processado");
        } catch (e) {
          log.error({ err: e, onboardingId }, "onboarding falhou");
        }
      })
    );
  });

  // Documentos da migração: fila própria, porque pode esperar um lote em
  // andamento na mesma instância sem segurar os contratos.
  await boss.work(QUEUE_MIGRACAO, { batchSize: 5 }, async (jobs) => {
    await Promise.all(
      jobs.map(async (job) => {
        const { onboardingId } = job.data as { onboardingId: string };
        try {
          await enviarMigracao(onboardingId);
          log.info({ onboardingId }, "migração processada");
        } catch (e) {
          log.error({ err: e, onboardingId }, "migração falhou");
        }
      })
    );
  });
}

main().catch((err) => {
  log.fatal({ err }, "worker encerrado por erro");
  process.exit(1);
});
