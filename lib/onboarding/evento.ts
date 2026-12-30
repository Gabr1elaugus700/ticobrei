import { prisma } from "../prisma";
import { log } from "../log";

/** Grava um marco no histórico do onboarding. Nunca derruba quem chamou. */
export async function logEventoOnboarding(
  onboardingId: string,
  tipo: string,
  mensagem?: string | null
): Promise<void> {
  try {
    await prisma.onboardingEvent.create({
      data: { onboardingId, tipo, mensagem: mensagem ?? null },
    });
  } catch (e) {
    log.warn({ err: e, onboardingId, tipo }, "falha ao gravar evento do onboarding");
  }
}
