"use server";

import { getTenantAtual, credenciaisEvolution } from "@/lib/tenant";
import {
  acompanharConexao,
  iniciarConexao,
  normalizarNumero,
  temInstancia,
  type Conexao,
} from "@/lib/whatsapp";
import type { EvolutionCreds } from "@/lib/creds";
import { log } from "@/lib/log";

export type ResultadoConexao = Conexao | { tipo: "erro"; mensagem: string };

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
    return { tipo: "erro", mensagem: "Não foi possível conectar agora. Tente de novo em instantes." };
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
