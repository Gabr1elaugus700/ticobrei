import PgBoss from "pg-boss";

/**
 * Fila de envio em cima do Postgres (pg-boss).
 * O clique "Disparar" só enfileira; o worker (worker/index.ts) consome
 * item a item respeitando o delay anti-bloqueio.
 */

export const QUEUE_ENVIO = "envio-item";

let boss: PgBoss | null = null;

export async function getBoss(): Promise<PgBoss> {
  if (boss) return boss;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL não definida.");
  boss = new PgBoss({ connectionString });
  boss.on("error", (err) => console.error("[pg-boss]", err));
  await boss.start();
  return boss;
}
