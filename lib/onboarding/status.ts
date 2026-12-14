/** Rótulos e tom visual dos estados do onboarding (spec §4). Puro. */

export type Tone = "neutral" | "info" | "ok" | "warn" | "err";

const BASE: Record<string, { label: string; tone: Tone }> = {
  rascunho: { label: "Rascunho", tone: "neutral" },
  contrato_gerado: { label: "Contrato gerado", tone: "info" },
  aguardando_assinatura: { label: "Aguardando assinatura", tone: "warn" },
  assinado: { label: "Assinado", tone: "info" },
  omie_ok: { label: "Cadastrado na Omie", tone: "info" },
  concluido: { label: "Concluído", tone: "ok" },
};

export function statusOnboarding(status: string): { label: string; tone: Tone } {
  if (BASE[status]) return BASE[status];
  if (status.startsWith("erro_")) {
    return {
      label: `Erro: ${status.slice(5).replace(/_/g, " ")}`,
      tone: "err",
    };
  }
  return { label: status, tone: "neutral" };
}

export const TONE_CLS: Record<Tone, string> = {
  neutral: "bg-canvas text-muted",
  info: "bg-brand-soft text-brand-strong",
  ok: "bg-received/10 text-received",
  warn: "bg-soon/10 text-soon",
  err: "bg-overdue/10 text-overdue",
};
