import { digits } from "./format";

/** Validadores puros, usados no navegador e no servidor. */

/** Valida CPF (tamanho + dígitos verificadores). */
export function validarCpf(cpf: string): boolean {
  const c = digits(cpf);
  if (c.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(c)) return false;
  const calc = (base: string, pesoIni: number): number => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoIni - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  if (calc(c.slice(0, 9), 10) !== Number(c[9])) return false;
  return calc(c.slice(0, 10), 11) === Number(c[10]);
}

/** Valida CNPJ (tamanho + dígitos verificadores). */
export function validarCnpj(cnpj: string): boolean {
  const c = digits(cnpj);
  if (c.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(c)) return false;
  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const calc = (base: string, pesos: number[]): number => {
    let soma = 0;
    for (let i = 0; i < pesos.length; i++) soma += Number(base[i]) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  if (calc(c.slice(0, 12), pesos1) !== Number(c[12])) return false;
  return calc(c.slice(0, 13), pesos2) === Number(c[13]);
}

/**
 * Nome e sobrenome, sem números. A ClickSign recusa o signatário quando o nome
 * tem uma palavra só, e o erro só apareceria depois de criado o contrato.
 */
export function validarNomeCompleto(nome: string): boolean {
  if (/\d/.test(nome)) return false;
  return nome.split(/\s+/).filter((p) => /\p{L}{2}/u.test(p)).length >= 2;
}

/** Telefone com DDD: 10 (fixo) ou 11 (celular) dígitos. */
export function validarTelefone(telefone: string): boolean {
  const n = digits(telefone).length;
  return n === 10 || n === 11;
}

/** Data "dd/mm/aaaa" que existe no calendário (recusa 31/02). */
export function validarData(data: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data.trim());
  if (!m) return false;
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return ano >= 1900 && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** Competência "mm/aaaa". */
export function validarCompetencia(v: string): boolean {
  return /^(0[1-9]|1[0-2])\/(19|20)\d{2}$/.test(v.trim());
}
