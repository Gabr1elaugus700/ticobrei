"use server";

import { getTenantAtual, credenciaisEvolution } from "@/lib/tenant";
import {
  acompanharConexao,
  FalhaEvolution,
  iniciarConexao,
  normalizarNumero,
  temInstancia,
  type Conexao,
} from "@/lib/whatsapp";
import type { EvolutionCreds } from "@/lib/creds";
import { log } from "@/lib/log";

export type ResultadoConexao = Conexao | { tipo: "erro"; mensagem: string };

function explicar(e: unknown, instancia: string): string {
  switch (e instanceof FalhaEvolution ? e.motivo : null) {
    case "chave":
      return "A Evolution recusou a API Key deste escritório. O administrador precisa conferir a chave em Config.";
    case "instancia":
      return `A instância "${instancia}" não existe na Evolution. O administrador precisa criá-la com esse nome.`;
    case "fora":
      return "A Evolution não respondeu. Tente de novo em instantes.";
    default:
      return "Não foi possível conectar agora. Tente de novo em instantes.";
  }
}

/** Qualquer usuário logado pode conectar; o escritório vem sempre da sessão. */
async function executar(
  acao: (creds: EvolutionCreds) => Promise<Conexao>
): Promise<ResultadoConexao> {
  const tenant = await getTenantAtual();
  if (!tenant) return { tipo: "erro", mensagem: "Sua sessão expirou. Entre de novo." };
  if (!temInstancia(tenant)) {
    return { tipo: "erro", mensagem: "O WhatsApp deste escritório ainda não foi configurado." };
  }
  try {
    return await acao(credenciaisEvolution(tenant));
  } catch (e) {
    log.warn({ err: e, tenantId: tenant.id }, "falha ao conectar o WhatsApp");
    return { tipo: "erro", mensagem: explicar(e, tenant.evolutionInstance) };
  }
}

export async function conectarPorQrCode(): Promise<ResultadoConexao> {
  return executar((creds) => iniciarConexao(creds));
}

export async function conectarPorCodigo(numero: string): Promise<ResultadoConexao> {
  const n = normalizarNumero(String(numero));
  if (!n) return { tipo: "erro", mensagem: "Informe o número com DDD." };
  return executar((creds) => iniciarConexao(creds, n));
}

export async function acompanharWhatsapp(): Promise<ResultadoConexao> {
  return executar(acompanharConexao);
}
