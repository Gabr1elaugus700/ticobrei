import PgBoss from "pg-boss";
import { log } from "./log";

/**
 * Fila de envio em cima do Postgres (pg-boss).
 * O disparo só enfileira o lote; o worker (worker/index.ts) consome e
 * processa item a item respeitando o delay anti-bloqueio.
 */

export const QUEUE_LOTE = "enviar-lote";
export const QUEUE_ONBOARDING = "processar-onboarding";
export const QUEUE_MIGRACAO = "enviar-migracao";

let boss: PgBoss | null = null;

export async function getBoss(): Promise<PgBoss> {
  if (boss) return boss;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL não definida.");
  boss = new PgBoss({ connectionString });
  boss.on("error", (err) => log.error({ err }, "erro na fila (pg-boss)"));
  await boss.start();
  return boss;
}

/** Enfileira um lote para o worker processar. */
export async function enfileirarLote(batchId: string): Promise<void> {
  const b = await getBoss();
  await b.createQueue(QUEUE_LOTE);
  await b.send(QUEUE_LOTE, { batchId });
}

/**
 * Enfileira um onboarding para o worker avançar o próximo passo. O job só vale
 * enquanto o onboarding estiver em `status`: um job repetido não faz nada.
 */
export async function enfileirarOnboarding(
  onboardingId: string,
  status: string
): Promise<void> {
  const b = await getBoss();
  await b.createQueue(QUEUE_ONBOARDING);
  await b.send(QUEUE_ONBOARDING, { onboardingId, status });
}

/** Enfileira o envio dos documentos da migração contábil. */
export async function enfileirarMigracao(onboardingId: string): Promise<void> {
  const b = await getBoss();
  await b.createQueue(QUEUE_MIGRACAO);
  await b.send(QUEUE_MIGRACAO, { onboardingId });
}
