import crypto from "crypto";

/** Tópicos da Omie que afetam o lote do dia, com o nome exibido na tela. Os demais são ignorados. */
export const TOPICOS_LOTE_DO_DIA: ReadonlyMap<string, string> = new Map([
  ["Financas.ContaReceber.BoletoGerado", "Boleto gerado"],
  ["Financas.ContaReceber.Incluido", "Título incluído"],
  ["Financas.ContaReceber.BoletoCancelado", "Boleto cancelado"],
  ["Financas.ContaReceber.Excluido", "Título excluído"],
  ["Financas.ContaReceber.BaixaRealizada", "Título pago"],
]);

export type AvisoOmie = {
  chave: string;
  topico: string | null;
  status: "pendente" | "ignorado";
  motivo: string | null;
};

export function gerarTokenWebhook(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function texto(v: unknown): string | null {
  if (typeof v === "number") return String(v);
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Lê o corpo cru de um aviso e decide se ele interessa. Nunca lança: aviso que
 * não dá para usar vira `ignorado`, porque recusá-lo bloquearia os seguintes.
 *
 * O `appKey` só é conferido quando vem no corpo.
 */
export function lerAviso(corpo: string, appKeyDoTenant: string): AvisoOmie {
  const hash = `sha256:${crypto.createHash("sha256").update(corpo).digest("hex")}`;

  let json: unknown;
  try {
    json = JSON.parse(corpo);
  } catch {
    return { chave: hash, topico: null, status: "ignorado", motivo: "JSON inválido" };
  }

  const obj = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const messageId = texto(obj.messageId);
  const topico = texto(obj.topic);
  const appKey = texto(obj.appKey);
  const base = { chave: messageId ? `msg:${messageId}` : hash, topico };

  if (appKey && appKey !== appKeyDoTenant) {
    // Chave própria: não pode ocupar o id de um aviso legítimo.
    return { chave: hash, topico, status: "ignorado", motivo: "appKey de outra conta" };
  }
  if (!topico || !TOPICOS_LOTE_DO_DIA.has(topico)) {
    return { ...base, status: "ignorado", motivo: "Tópico sem interesse" };
  }
  return { ...base, status: "pendente", motivo: null };
}
