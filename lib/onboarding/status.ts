/**
 * Estados da máquina do onboarding (spec §4) — fonte única — + rótulos/tom
 * visual. Puro. Qualquer novo estado entra aqui e os consumidores
 * (processo, webhook, telas, recuperação) passam a enxergá-lo sem strings
 * cruas espalhadas.
 */

export type Tone = "neutral" | "info" | "ok" | "warn" | "err";

/** Passos que podem falhar; compõem `erro_<passo>`. */
export const PASSO = {
  contrato: "contrato",
  clicksign: "clicksign",
  assinatura: "assinatura",
  omie: "omie",
} as const;
export type Passo = (typeof PASSO)[keyof typeof PASSO];

/** Estado de erro de um passo (ex.: `erro_omie`). Único ponto que o monta. */
export function estadoErro(passo: Passo): string {
  return `erro_${passo}`;
}
export function ehErro(status: string): boolean {
  return status.startsWith("erro_");
}

/** Estados da máquina (spec §4). */
export const EST = {
  rascunho: "rascunho",
  contratoGerado: "contrato_gerado",
  aguardandoAssinatura: "aguardando_assinatura",
  assinado: "assinado",
  omieOk: "omie_ok",
  concluido: "concluido",
  erroContrato: estadoErro(PASSO.contrato),
  erroClicksign: estadoErro(PASSO.clicksign),
  erroAssinatura: estadoErro(PASSO.assinatura),
  erroOmie: estadoErro(PASSO.omie),
} as const;

/** Estados "ativos" — a tela faz auto-refresh enquanto está num deles. */
export const EM_ANDAMENTO: ReadonlySet<string> = new Set([
  EST.rascunho,
  EST.contratoGerado,
  EST.aguardandoAssinatura,
  EST.assinado,
  EST.omieOk,
]);

/**
 * Órfãos reenfileirados no boot do worker: têm um passo pendente da
 * plataforma (não dependem do webhook). `aguardando_assinatura` fica de fora.
 */
export const ORFAOS_RETOMAVEIS: readonly string[] = [
  EST.rascunho,
  EST.contratoGerado,
  EST.assinado,
  EST.omieOk,
];

/**
 * Já passou pela Omie: o webhook não deve re-disparar `assinado` (idempotência
 * contra reentregas do ClickSign).
 */
export const JA_PROCESSADO: ReadonlySet<string> = new Set([
  EST.omieOk,
  EST.concluido,
]);

const BASE: Record<string, { label: string; tone: Tone }> = {
  [EST.rascunho]: { label: "Rascunho", tone: "neutral" },
  [EST.contratoGerado]: { label: "Contrato gerado", tone: "info" },
  [EST.aguardandoAssinatura]: { label: "Aguardando assinatura", tone: "warn" },
  [EST.assinado]: { label: "Assinado", tone: "info" },
  [EST.omieOk]: { label: "Cadastrado na Omie", tone: "info" },
  [EST.concluido]: { label: "Concluído", tone: "ok" },
};

export function statusOnboarding(status: string): { label: string; tone: Tone } {
  if (BASE[status]) return BASE[status];
  if (ehErro(status)) {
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
