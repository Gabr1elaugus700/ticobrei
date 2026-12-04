export function formatBRL(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/** Número com 2 casas no padrão pt-BR, sem símbolo (ex: 1.234,56). */
export function formatNumero(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Converte "dd/mm/aaaa" (formato da Omie) em Date, ou null. */
export function parseDataOmie(data: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data?.trim() ?? "");
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Dias até o vencimento a partir de hoje (negativo = vencido), ou null. */
export function diasAteVencer(venc: string): number | null {
  const d = parseDataOmie(venc);
  if (!d) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - hoje.getTime()) / 86_400_000);
}

export type SituacaoTone = "prazo" | "soon" | "overdue";

export type Situacao = {
  tone: SituacaoTone;
  quando: string; // texto relativo ("Vence em 3 dias")
  label: string; // rótulo da pill ("No prazo")
};

/** Situação de cobrança a partir dos dias até o vencimento. */
export function situacaoVenc(dias: number | null): Situacao {
  if (dias == null) return { tone: "prazo", quando: "—", label: "Sem data" };
  if (dias < 0)
    return {
      tone: "overdue",
      quando: dias === -1 ? "Venceu há 1 dia" : `Venceu há ${-dias} dias`,
      label: "Vencido",
    };
  if (dias === 0) return { tone: "soon", quando: "Vence hoje", label: "Vence em breve" };
  if (dias <= 3)
    return {
      tone: "soon",
      quando: dias === 1 ? "Vence amanhã" : `Vence em ${dias} dias`,
      label: "Vence em breve",
    };
  return { tone: "prazo", quando: `Vence em ${dias} dias`, label: "No prazo" };
}
