import { z } from "zod";
import { digits, dateInputParaOmie } from "@/lib/format";
import { somarDiasUteis } from "@/lib/diasUteis";
import { validarCnpj, validarCompetencia, validarData, validarTelefone } from "@/lib/validacao";
import { variaveisDesconhecidas } from "./mensagem";

/**
 * Dados da migração contábil (docs/specs/migracao-contabil.md): validação,
 * sugestões e normalização. Puro, usado no navegador e no servidor.
 */

const DIAS_UTEIS_PRAZO = 10;

/** Os documentos são da Orien: só ela tem a migração contábil (R9). */
export function temMigracao(tenant: { slug: string }): boolean {
  return tenant.slug === "orien";
}

export const CONTATO_ORIEN = {
  contato: "Adilson Oliveira - Contador",
  telefone: "(44) 3227-4555",
  email: "adilson@oriencontabil.com.br",
};

/** "dd/mm/aaaa" → "aaaammdd", para comparar datas. */
const ordem = (data: string) => data.split("/").reverse().join("");

/** "01/2026 a 12/2026": dois meses válidos, em ordem. */
function validarPeriodo(v: string): boolean {
  const [de, ate, resto] = v.split(" a ");
  if (resto !== undefined || !de || !ate) return false;
  return validarCompetencia(de) && validarCompetencia(ate) && ordem(de) <= ordem(ate);
}

const data = z.string().trim().refine(validarData, "Informe uma data válida (dd/mm/aaaa).");

export const mensagemSchema = z
  .string()
  .trim()
  .min(1, "Escreva a mensagem.")
  .superRefine((v, ctx) => {
    const erradas = variaveisDesconhecidas(v);
    if (erradas.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Variável desconhecida: ${erradas.join(", ")}.`,
      });
    }
  });

export const migracaoSchema = z
  .object({
    anterior: z.string().trim().min(1, "Informe o escritório anterior."),
    cnpjAnterior: z.string().refine(validarCnpj, "CNPJ inválido."),
    fimAnterior: data,
    inicio: data,
    ultimaComp: z.string().trim().refine(validarCompetencia, "Use o formato mm/aaaa."),
    exercicio: z.string().trim().regex(/^(19|20)\d{2}$/, "Informe o ano com 4 dígitos."),
    periodoBalancete: z
      .string()
      .trim()
      .refine(validarPeriodo, "Use mm/aaaa a mm/aaaa, em ordem."),
    prazo: data,
    contato: z.string().trim().min(1, "Informe o contato."),
    telefone: z.string().refine(validarTelefone, "Telefone deve ter 10 ou 11 dígitos."),
    email: z.string().trim().email("E-mail inválido."),
    mensagem: mensagemSchema,
  })
  .superRefine((d, ctx) => {
    if (
      validarData(d.fimAnterior) &&
      validarData(d.inicio) &&
      ordem(d.inicio) <= ordem(d.fimAnterior)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["inicio"],
        message: "O início deve ser depois do fim do anterior.",
      });
    }
  });

/** Dados guardados no onboarding; a mensagem fica em campo próprio. */
export type DadosMigracao = Omit<z.infer<typeof migracaoSchema>, "mensagem">;

export function normalizarMigracao(d: z.infer<typeof migracaoSchema>): DadosMigracao {
  const { mensagem: _mensagem, ...dados } = d;
  return {
    ...dados,
    cnpjAnterior: digits(d.cnpjAnterior),
    telefone: digits(d.telefone),
  };
}

/** Valores sugeridos a partir do fim do contrato anterior ({} se a data for inválida). */
export function sugerirPorFim(
  fim: string
): Partial<Pick<DadosMigracao, "inicio" | "ultimaComp" | "exercicio" | "periodoBalancete">> {
  if (!validarData(fim)) return {};
  const [dia, mes, ano] = fim.trim().split("/");
  const seguinte = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia) + 1));
  return {
    inicio: dateInputParaOmie(seguinte.toISOString().slice(0, 10)) ?? "",
    ultimaComp: `${mes}/${ano}`,
    exercicio: ano,
    periodoBalancete: `01/${ano} a ${mes}/${ano}`,
  };
}

/** Prazo de entrega: 10 dias úteis após o preenchimento ("yyyy-mm-dd" → "dd/mm/aaaa"). */
export function prazoSugerido(hoje: string): string {
  return dateInputParaOmie(somarDiasUteis(hoje, DIAS_UTEIS_PRAZO)) ?? "";
}

/** O prazo cai antes do fim do contrato anterior: só avisa, não bloqueia (R13). */
export function prazoAntesDoFim(prazo: string, fim: string): boolean {
  return validarData(prazo) && validarData(fim) && ordem(prazo) < ordem(fim);
}
