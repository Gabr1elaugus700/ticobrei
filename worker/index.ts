import "dotenv/config";
import { getBoss, QUEUE_ENVIO } from "../lib/queue";

/**
 * Worker de envio (Fase 0: esqueleto).
 * Roda como processo separado (PM2). Consome a fila item a item.
 *
 * Fase 3 preenche o handler: buscar o BatchItem, chamar Omie
 * (ObterBoleto / ObterPix) e ConsultarCliente, enviar via Evolution,
 * atualizar o status e aplicar o delay anti-bloqueio (5–60s) entre itens.
 */
async function main() {
  const boss = await getBoss();
  await boss.createQueue(QUEUE_ENVIO);

  console.log(`[worker] online — ouvindo a fila "${QUEUE_ENVIO}"`);

  await boss.work<{ itemId: string }>(QUEUE_ENVIO, async ([job]) => {
    const { itemId } = job.data;
    console.log(`[worker] item ${itemId} recebido (envio real chega na Fase 3)`);
  });
}

main().catch((err) => {
  console.error("[worker] erro fatal:", err);
  process.exit(1);
});
