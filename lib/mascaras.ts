import { digits, formatNumero } from "./format";

/** Máscaras de digitação dos campos de formulário. Aceitam valor parcial. */

/** Preenche o molde (`0` = dígito) até onde houver dígitos. */
function molde(valor: string, formato: string): string {
  const d = digits(valor);
  let out = "";
  let i = 0;
  for (const c of formato) {
    if (i >= d.length) break;
    out += c === "0" ? d[i++] : c;
  }
  return out;
}

export const MASCARAS = {
  cnpj: (v: string) => molde(v, "00.000.000/0000-00"),
  cpf: (v: string) => molde(v, "000.000.000-00"),
  cep: (v: string) => molde(v, "00000-000"),
  data: (v: string) => molde(v, "00/00/0000"),
  competencia: (v: string) => molde(v, "00/0000"),
  ano: (v: string) => molde(v, "0000"),
  dia: (v: string) => molde(v, "00"),
  periodo: (v: string) => molde(v, "00/0000 a 00/0000"),
  telefone: (v: string) =>
    molde(v, digits(v).length > 10 ? "(00) 00000-0000" : "(00) 0000-0000"),
  uf: (v: string) => v.replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase(),
  dinheiro: (v: string) => v.replace(/[^\d.,]/g, ""),
} satisfies Record<string, (v: string) => string>;

export type Mascara = keyof typeof MASCARAS;

/** Valor já aceito, reescrito em pt-BR ao sair do campo (`280` → `280,00`). */
export function formatarDinheiro(valor: number): string {
  return Number.isFinite(valor) && valor > 0 ? formatNumero(valor) : "";
}
