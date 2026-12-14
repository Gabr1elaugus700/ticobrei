import { prisma } from "@/lib/prisma";

/**
 * Número do contrato por tenant: sequência anual `AAAA/NNNNN` (RF-9 / RF-35).
 */

/** Formata ano + contador como `AAAA/NNNNN` (5 dígitos). */
export function formatNumeroContrato(ano: number, n: number): string {
  return `${ano}/${String(n).padStart(5, "0")}`;
}

/**
 * Reserva o próximo número da sequência (incrementa atomicamente) e devolve
 * no formato `AAAA/NNNNN`. Chamar ao criar o onboarding.
 */
export async function proximoNumeroContrato(
  tenantId: string,
  ano: number
): Promise<string> {
  const seq = await prisma.contratoSequencia.upsert({
    where: { tenantId_ano: { tenantId, ano } },
    create: { tenantId, ano, contador: 1 },
    update: { contador: { increment: 1 } },
  });
  return formatNumeroContrato(ano, seq.contador);
}

/**
 * Espia o próximo número SEM reservar — só para pré-preencher o formulário.
 * O operador pode editar; o número definitivo é reservado no submit.
 */
export async function peekProximoNumeroContrato(
  tenantId: string,
  ano: number
): Promise<string> {
  const seq = await prisma.contratoSequencia.findUnique({
    where: { tenantId_ano: { tenantId, ano } },
  });
  return formatNumeroContrato(ano, (seq?.contador ?? 0) + 1);
}
