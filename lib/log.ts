import pino from "pino";

/**
 * Log técnico: uma linha JSON por evento na saída padrão. Identifique o
 * contexto por ids (tenantId, batchId, itemId, onboardingId); nunca passe
 * credenciais, telefones ou o corpo dos avisos. O histórico do negócio fica no
 * banco (BatchEvent, OnboardingEvent, OmieEvento).
 */

/** Esconde e-mails, senha em URL de conexão e números longos (telefone, CPF, CNPJ). */
export function mascarar(texto: string): string {
  return texto
    .replace(/:\/\/[^\s/@]+@/g, "://***@")
    .replace(/[^\s@"'<>:=]+@[^\s@"'<>,]+\.[a-z]{2,}/gi, "***")
    .replace(/\+?\(?\d[\d.\-/() ]{6,}\d/g, "***");
}

/**
 * Resume um erro sem as propriedades extras, que podem trazer dados de
 * clientes. As mensagens do Prisma incluem os argumentos da consulta; só a
 * última linha, com o motivo, é mantida.
 */
export function resumirErro(e: unknown) {
  if (!(e instanceof Error)) return { message: mascarar(String(e)).slice(0, 500) };
  const mensagem = e.name.startsWith("PrismaClient")
    ? (e.message.trim().split("\n").pop() ?? "")
    : e.message;
  const code = (e as { code?: unknown }).code;
  return {
    type: e.name,
    ...(typeof code === "string" || typeof code === "number" ? { code } : {}),
    message: mascarar(mensagem).slice(0, 500),
    stack: (e.stack ?? "")
      .split("\n")
      .filter((l) => /^\s+at /.test(l))
      .slice(0, 10)
      .join("\n"),
  };
}

export const log = pino({
  level: process.env.LOG_LEVEL || "info",
  base: null,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (level) => ({ level }) },
  serializers: { err: resumirErro },
});
