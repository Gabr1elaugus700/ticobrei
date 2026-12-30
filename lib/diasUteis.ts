/**
 * Dias úteis no calendário nacional (docs/specs/migracao-contabil.md, R10/R11).
 * Datas em "yyyy-mm-dd", sempre em UTC, para não depender do fuso da máquina.
 */

const DIA_MS = 86_400_000;

const FERIADOS_FIXOS = new Set([
  "01-01", // Confraternização Universal
  "04-21", // Tiradentes
  "05-01", // Dia do Trabalho
  "09-07", // Independência
  "10-12", // Nossa Senhora Aparecida
  "11-02", // Finados
  "11-15", // Proclamação da República
  "11-20", // Consciência Negra
  "12-25", // Natal
]);

/** Dias em relação à Páscoa: segunda e terça de Carnaval, Sexta-feira Santa e Corpus Christi. */
const MOVEIS = new Set([-48, -47, -2, 60]);

/** Domingo de Páscoa (algoritmo gregoriano anônimo), em ms UTC. */
function pascoa(ano: number): number {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1);
}

function ehDiaUtil(d: Date): boolean {
  const semana = d.getUTCDay();
  if (semana === 0 || semana === 6) return false;
  if (FERIADOS_FIXOS.has(d.toISOString().slice(5, 10))) return false;
  return !MOVEIS.has(Math.round((d.getTime() - pascoa(d.getUTCFullYear())) / DIA_MS));
}

/** Soma `n` dias úteis, contados a partir do dia seguinte a `inicio`. */
export function somarDiasUteis(inicio: string, n: number): string {
  const d = new Date(`${inicio}T00:00:00Z`);
  for (let faltam = n; faltam > 0; ) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (ehDiaUtil(d)) faltam--;
  }
  return d.toISOString().slice(0, 10);
}
