/**
 * Filtros da lista de títulos: situação + data de faturamento.
 * Lógica pura (sem fetch/DB/React) — é o seam de teste do recorte.
 *
 * "Faturamento" = data de REGISTRO do título na Omie (ver CONTEXT.md),
 * não a data de emissão.
 */
import { hojeInput } from "@/lib/format";

/** Situação do título — mesma grafia que a Omie aceita em filtrar_por_status. */
export type SituacaoFiltro = "AVENCER" | "ATRASADO" | "EMABERTO";

export const SITUACOES: { valor: SituacaoFiltro; label: string }[] = [
  { valor: "AVENCER", label: "A vencer" },
  { valor: "ATRASADO", label: "Atrasado" },
  { valor: "EMABERTO", label: "Em aberto" },
];

export type FiltrosTitulos = {
  situacao: SituacaoFiltro;
  registroDe: string | null; // yyyy-mm-dd (formato do <input type="date">)
  registroAte: string | null; // yyyy-mm-dd
};

/** Entrada crua de searchParams (Next App Router). */
export type SearchParamsInput = Record<string, string | string[] | undefined>;

const SITUACOES_VALIDAS: SituacaoFiltro[] = ["AVENCER", "ATRASADO", "EMABERTO"];
const RE_INPUT = /^\d{4}-\d{2}-\d{2}$/;

function ehSituacao(v: string | undefined): v is SituacaoFiltro {
  return v != null && (SITUACOES_VALIDAS as string[]).includes(v);
}

function dataValida(v: string | undefined): string | null {
  return v != null && RE_INPUT.test(v) ? v : null;
}

function primeiro(sp: SearchParamsInput, chave: string): string | undefined {
  const v = sp[chave];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * searchParams -> FiltrosTitulos, aplicando os defaults.
 *
 * - situação ausente/inválida  -> "AVENCER"
 * - `de`/`ate` AUSENTES da URL  -> hoje (primeira visita: "faturado hoje")
 * - `de`/`ate` presentes porém vazios/inválidos -> null (sem limite; o operador
 *   abriu a janela de propósito)
 *
 * `hoje` é injetável para tornar os defaults testáveis.
 */
export function parseFiltros(
  sp: SearchParamsInput,
  hoje: string = hojeInput()
): FiltrosTitulos {
  const situacaoRaw = primeiro(sp, "situacao");
  const situacao: SituacaoFiltro = ehSituacao(situacaoRaw) ? situacaoRaw : "AVENCER";

  const registroDe = "de" in sp ? dataValida(primeiro(sp, "de")) : hoje;
  const registroAte = "ate" in sp ? dataValida(primeiro(sp, "ate")) : hoje;

  return { situacao, registroDe, registroAte };
}

/** FiltrosTitulos -> query string para a navegação (URL). */
export function filtrosParaQuery(f: FiltrosTitulos): string {
  const p = new URLSearchParams();
  p.set("situacao", f.situacao);
  p.set("de", f.registroDe ?? "");
  p.set("ate", f.registroAte ?? "");
  return p.toString();
}

/** Filtros padrão (situação A Vencer, data de registro = hoje nos dois lados). */
export function filtrosPadrao(hoje: string = hojeInput()): FiltrosTitulos {
  return { situacao: "AVENCER", registroDe: hoje, registroAte: hoje };
}
