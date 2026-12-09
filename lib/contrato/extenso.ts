/**
 * Valor monetário por extenso em pt-BR (ex.: 280,50 → "duzentos e oitenta
 * reais e cinquenta centavos"). Usado no texto do contrato (RF-16). Pura.
 */

const UNIDADES = [
  "", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
];
const DEZ_A_DEZENOVE = [
  "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis",
  "dezessete", "dezoito", "dezenove",
];
const DEZENAS = [
  "", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta",
  "oitenta", "noventa",
];
const CENTENAS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos",
  "seiscentos", "setecentos", "oitocentos", "novecentos",
];

/** Grupo de 0–999 por extenso. */
function grupo(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CENTENAS[c]);
  if (resto) {
    if (resto < 10) partes.push(UNIDADES[resto]);
    else if (resto < 20) partes.push(DEZ_A_DEZENOVE[resto - 10]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

/** Inteiro ≥ 0 por extenso (até milhões). */
export function inteiroPorExtenso(n: number): string {
  if (n === 0) return "zero";
  const milhoes = Math.floor(n / 1_000_000);
  const milhares = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;

  const grupos: { texto: string; valor: number }[] = [];
  if (milhoes) {
    grupos.push({
      texto: milhoes === 1 ? "um milhão" : `${grupo(milhoes)} milhões`,
      valor: milhoes,
    });
  }
  if (milhares) {
    grupos.push({
      texto: milhares === 1 ? "mil" : `${grupo(milhares)} mil`,
      valor: milhares,
    });
  }
  if (resto) grupos.push({ texto: grupo(resto), valor: resto });

  let out = "";
  grupos.forEach((g, i) => {
    if (i === 0) {
      out = g.texto;
    } else {
      // Regra do "e": antes do último grupo quando < 100 ou centena exata.
      const usaE = g.valor < 100 || g.valor % 100 === 0;
      out += (usaE ? " e " : " ") + g.texto;
    }
  });
  return out;
}

/** Valor em reais por extenso. */
export function valorPorExtenso(valor: number): string {
  const reais = Math.floor(valor + 1e-9);
  const centavos = Math.round((valor - reais) * 100);

  const parteReais =
    reais === 1 ? "um real" : `${inteiroPorExtenso(reais)} reais`;

  if (centavos === 0) return parteReais;

  const parteCent =
    centavos === 1 ? "um centavo" : `${inteiroPorExtenso(centavos)} centavos`;

  if (reais === 0) return parteCent;
  return `${parteReais} e ${parteCent}`;
}
