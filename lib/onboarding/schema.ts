import { z } from "zod";
import { digits } from "@/lib/format";

/**
 * Validação e normalização do formulário de onboarding (RF-5/6/8/11).
 * Validadores puros (seams de teste) + schema zod do submit.
 */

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

/** Telefone com DDD: 10 (fixo) ou 11 (celular) dígitos. */
export function validarTelefone(telefone: string): boolean {
  const n = digits(telefone).length;
  return n === 10 || n === 11;
}

/** Separa telefone em DDD (2 díg.) + número (restante). */
export function separarTelefone(telefone: string): {
  ddd: string;
  numero: string;
} {
  const d = digits(telefone);
  return { ddd: d.slice(0, 2), numero: d.slice(2) };
}

/**
 * Converte o honorário digitado (pt-BR: milhar ".", decimal ",") em número.
 * Ex.: "R$ 1.234,56" → 1234.56; "280" → 280; "280,50" → 280.5.
 */
export function parseHonorarios(valor: string): number {
  const limpo = (valor ?? "").replace(/[^\d,.-]/g, "");
  const normal = limpo.replace(/\./g, "").replace(",", ".");
  const n = Number(normal);
  return Number.isFinite(n) ? n : NaN;
}

export const onboardingSchema = z.object({
  // Cliente
  razao: z
    .string()
    .trim()
    .min(1, "Informe a razão social.")
    // RF-28: a Omie rejeita razão social começando com "Cliente" (usa esse
    // prefixo para clientes autogerados). Barra no submit em vez de falhar o
    // passo Omie lá na frente (deixaria o onboarding em erro_omie).
    .refine(
      (v) => !/^cliente\b/i.test(v),
      'A razão social não pode começar com "Cliente" (restrição da Omie).'
    ),
  cnpj: z.string().refine((v) => validarCnpj(v), "CNPJ inválido."),
  rep: z.string().trim().min(1, "Informe o representante."),
  cpf: z.string().refine((v) => validarCpf(v), "CPF inválido."),
  nacionalidade: z.string().trim().optional(),
  profissao: z.string().trim().optional(),
  enderecoRep: z.string().trim().optional(),
  // Contato
  email: z.string().trim().email("E-mail inválido."),
  telefone: z
    .string()
    .refine((v) => validarTelefone(v), "Telefone deve ter 10 ou 11 dígitos."),
  // Endereço estruturado
  cep: z.string().refine((v) => digits(v).length === 8, "CEP inválido."),
  logradouro: z.string().trim().min(1, "Informe o logradouro."),
  numeroEnd: z.string().trim().min(1, "Informe o número."),
  complemento: z.string().trim().optional(),
  bairro: z.string().trim().min(1, "Informe o bairro."),
  cidade: z.string().trim().min(1, "Informe a cidade."),
  uf: z.string().trim().length(2, "UF deve ter 2 letras."),
  // Contrato
  numero: z.string().trim().min(1, "Informe o número do contrato."),
  numeroSugerido: z.string().trim().optional(),
  honorarios: z
    .string()
    .refine((v) => parseHonorarios(v) > 0, "Honorário deve ser maior que zero."),
  diaVencimento: z.coerce
    .number()
    .int()
    .min(1, "Dia entre 1 e 31.")
    .max(31, "Dia entre 1 e 31."),
  local: z.string().trim().min(1, "Informe o local."),
  dataAssinatura: z
    .string()
    .trim()
    .regex(/^\d{2}\/\d{2}\/\d{4}$/, "Data deve estar no formato dd/mm/aaaa."),
  // Bloco troca de escritório (RF-10): só persistido.
  trocaEscritorio: z.record(z.unknown()).optional(),
});

export type OnboardingForm = z.infer<typeof onboardingSchema>;

export type OnboardingNormalizado = {
  razao: string;
  cnpj: string;
  rep: string;
  cpf: string;
  nacionalidade: string | null;
  profissao: string | null;
  enderecoRep: string | null;
  email: string;
  telefoneDdd: string;
  telefoneNumero: string;
  cep: string;
  logradouro: string;
  numeroEnd: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
  numero: string;
  honorarios: number;
  diaVencimento: number;
  local: string;
  dataAssinatura: string;
  trocaEscritorio: Record<string, unknown> | null;
};

/** Normaliza o formulário validado para o shape persistido/usado nas APIs. */
export function normalizarOnboarding(d: OnboardingForm): OnboardingNormalizado {
  const tel = separarTelefone(d.telefone);
  return {
    razao: d.razao,
    cnpj: digits(d.cnpj),
    rep: d.rep,
    cpf: digits(d.cpf),
    nacionalidade: d.nacionalidade?.trim() || null,
    profissao: d.profissao?.trim() || null,
    enderecoRep: d.enderecoRep?.trim() || null,
    email: d.email,
    telefoneDdd: tel.ddd,
    telefoneNumero: tel.numero,
    cep: digits(d.cep),
    logradouro: d.logradouro,
    numeroEnd: d.numeroEnd,
    complemento: d.complemento?.trim() || null,
    bairro: d.bairro,
    cidade: d.cidade,
    uf: d.uf.toUpperCase(),
    numero: d.numero,
    honorarios: parseHonorarios(d.honorarios),
    diaVencimento: d.diaVencimento,
    local: d.local,
    dataAssinatura: d.dataAssinatura,
    trocaEscritorio: d.trocaEscritorio ?? null,
  };
}
