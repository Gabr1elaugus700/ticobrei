import { z } from "zod";
import { digits } from "@/lib/format";
import {
  validarCpf,
  validarCnpj,
  validarTelefone,
  validarData,
  validarNomeCompleto,
} from "@/lib/validacao";
import { migracaoSchema, normalizarMigracao, type DadosMigracao } from "@/lib/migracao/dados";

export { validarCpf, validarCnpj, validarTelefone };

/**
 * Validação e normalização do formulário de onboarding (RF-5/6/8/11).
 * Validadores puros (seams de teste) + schema zod do submit.
 */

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
  rep: z
    .string()
    .trim()
    .refine(validarNomeCompleto, "Informe o nome e o sobrenome do representante, sem números."),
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
    .refine((v) => validarData(v), "Informe uma data válida (dd/mm/aaaa)."),
  // Migração contábil: presente só quando o operador marca a opção.
  migracao: migracaoSchema.optional(),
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
  migracao: DadosMigracao | null;
  migracaoMensagem: string | null;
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
    migracao: d.migracao ? normalizarMigracao(d.migracao) : null,
    migracaoMensagem: d.migracao?.mensagem ?? null,
  };
}

/** Valida o formulário e devolve a primeira mensagem de cada campo, pelo nome dele. */
export function errosDoFormulario(raw: unknown): Record<string, string> {
  const r = onboardingSchema.safeParse(raw);
  const erros: Record<string, string> = {};
  if (r.success) return erros;
  for (const i of r.error.issues) erros[i.path.join(".")] ??= i.message;
  return erros;
}
