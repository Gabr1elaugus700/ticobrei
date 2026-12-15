/** Só os dígitos de uma string (remove tudo que não for 0-9). */
export function digits(s: string | null | undefined): string {
  return (s ?? "").replace(/\D/g, "");
}

/**
 * CPF com máscara (`000.000.000-00`) a partir dos dígitos. A ClickSign v3
 * rejeita o CPF cru no campo `documentation` do signatário (HTTP 400), exigindo
 * a máscara — ao contrário do que o exemplo da doc sugere. Se não vierem 11
 * dígitos, devolve só os dígitos (deixa a validação da API acusar).
 */
export function formatarCpf(cpf: string | null | undefined): string {
  const c = digits(cpf);
  if (c.length !== 11) return c;
  return `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;
}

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

/** Converte "yyyy-mm-dd" (input date) em "dd/mm/aaaa" (formato da Omie), ou null. */
export function dateInputParaOmie(v: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((v ?? "").trim());
  if (!m) return null;
  const [, yyyy, mm, dd] = m;
  return `${dd}/${mm}/${yyyy}`;
}

/** Converte "dd/mm/aaaa" (Omie) em "yyyy-mm-dd" (input date), ou null. */
export function omieParaDateInput(v: string | null | undefined): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((v ?? "").trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  return `${yyyy}-${mm}-${dd}`;
}

/** Data de hoje em "yyyy-mm-dd", no fuso de São Paulo (independe do TZ do servidor). */
export function hojeInput(): string {
  // "en-CA" formata como yyyy-mm-dd
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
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
