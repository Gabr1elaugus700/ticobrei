"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { encrypt } from "@/lib/crypto";
import { credenciaisClicksign } from "@/lib/creds";
import { criarWebhook, normalizarAmbiente } from "@/lib/clicksign";
import { mensagemSchema, temMigracao } from "@/lib/migracao/dados";
import { gerarTokenWebhook, hashToken } from "@/lib/omie-webhook";

/** Exige um admin do escritório (ou super-admin) e devolve o tenant atual. */
async function exigirTenantAdmin() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (
    !session?.user ||
    (role !== "admin_escritorio" && role !== "super_admin")
  ) {
    throw new Error("Sem permissão para alterar as configurações.");
  }
  const tenant = await getTenantAtual();
  if (!tenant) throw new Error("Sessão inválida.");
  return tenant;
}

/** URL pública do portal, sem barra no fim. */
function urlPublica(): string {
  return (process.env.AUTH_URL ?? "https://garbai.com.br").replace(/\/+$/, "");
}

const schema = z.object({
  nome: z.string().min(1),
  evolutionBaseUrl: z.string().min(1),
  instanciaPadrao: z.string().optional(), // checkbox
  mensagemTemplate: z.string().min(1),
  migracaoMensagem: mensagemSchema.optional(), // só nos escritórios com migração
  corPrimaria: z.string().min(1),
  whatsappAdmin: z.string().optional(),
  // Segredos: só atualizam quando preenchidos.
  omieAppKey: z.string().optional(),
  omieAppSecret: z.string().optional(),
  loteDoDia: z.string().optional(), // checkbox: ausente = desligado
  evolutionApiKey: z.string().optional(),
  // ClickSign (segredos cifrados + ambiente).
  clicksignToken: z.string().optional(),
  clicksignAmbiente: z.string().optional(),
  clicksignWebhookSecret: z.string().optional(),
  // Molde do Contrato de Serviço na Omie (não secreto).
  omieContratoCodServico: z.string().optional(),
  omieContratoContaCorrente: z.string().optional(),
  omieContratoCategoria: z.string().optional(),
  omieContratoTipoVencimento: z.string().optional(),
});

export async function salvarConfig(formData: FormData): Promise<void> {
  const tenant = await exigirTenantAdmin();

  const raw = Object.fromEntries(formData.entries());
  const d = schema.parse(raw);

  const data: Record<string, unknown> = {
    nome: d.nome,
    evolutionBaseUrl: d.evolutionBaseUrl,
    mensagemTemplate: d.mensagemTemplate,
    corPrimaria: d.corPrimaria,
    whatsappAdmin: d.whatsappAdmin?.trim() || null,
    loteDoDia: d.loteDoDia === "on",
  };

  if (temMigracao(tenant) && d.migracaoMensagem) data.migracaoMensagem = d.migracaoMensagem;

  // A instância tem sempre o nome do escritório; só muda para esse padrão.
  if (d.instanciaPadrao === "on") data.evolutionInstance = tenant.slug;

  if (d.omieAppKey?.trim()) data.omieAppKey = encrypt(d.omieAppKey.trim());
  if (d.omieAppSecret?.trim())
    data.omieAppSecret = encrypt(d.omieAppSecret.trim());
  if (d.evolutionApiKey?.trim())
    data.evolutionApiKey = encrypt(d.evolutionApiKey.trim());

  // ClickSign: segredos cifrados só quando preenchidos; ambiente sempre.
  if (d.clicksignToken?.trim())
    data.clicksignToken = encrypt(d.clicksignToken.trim());
  if (d.clicksignWebhookSecret?.trim())
    data.clicksignWebhookSecret = encrypt(d.clicksignWebhookSecret.trim());
  if (d.clicksignAmbiente) {
    const novo = normalizarAmbiente(d.clicksignAmbiente);
    const trocou = novo !== normalizarAmbiente(tenant.clicksignAmbiente);
    // Sandbox e produção têm hosts e access tokens distintos: trocar só o
    // ambiente manteria o token do outro e daria 401. O webhook (e seu
    // segredo HMAC) também é por conta/ambiente → precisa ser registrado de novo.
    if (trocou && tenant.clicksignToken && !d.clicksignToken?.trim()) {
      throw new Error(
        "Ao trocar o ambiente da ClickSign, informe o access token do novo ambiente."
      );
    }
    if (trocou && !d.clicksignWebhookSecret?.trim()) {
      data.clicksignWebhookSecret = null;
    }
    data.clicksignAmbiente = novo;
  }

  // Molde do contrato (não secreto): atualiza sempre (permite limpar).
  data.omieContratoCodServico = d.omieContratoCodServico?.trim() || null;
  data.omieContratoContaCorrente = d.omieContratoContaCorrente?.trim() || null;
  data.omieContratoCategoria = d.omieContratoCategoria?.trim() || null;
  data.omieContratoTipoVencimento = d.omieContratoTipoVencimento?.trim() || null;

  await prisma.tenant.update({ where: { id: tenant.id }, data });

  redirect("/config?ok=1");
}

/**
 * RF-25: registra 1 webhook na conta ClickSign do tenant apontando para a rota
 * pública do portal e guarda o secret HMAC devolvido (cifrado). Dispensa colar
 * o segredo à mão. Requer o token ClickSign já salvo; a URL pública vem de
 * AUTH_URL (fallback para o domínio da spec, útil no go-live). Para sandbox/
 * ngrok (RNF-5), ajuste AUTH_URL antes de registrar.
 */
export async function registrarWebhookClicksign(): Promise<void> {
  const tenant = await exigirTenantAdmin();

  const creds = credenciaisClicksign(tenant);
  const endpoint = `${urlPublica()}/api/clicksign/webhook`;

  const { secret } = await criarWebhook(creds, endpoint);
  if (!secret) {
    throw new Error(
      "A ClickSign não devolveu o segredo do webhook. Confira o token e o ambiente."
    );
  }

  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { clicksignWebhookSecret: encrypt(secret) },
  });

  redirect("/config?ok=webhook");
}

/**
 * Gera a URL do webhook da Omie e devolve uma única vez: o banco guarda só o
 * hash do token. Gerar de novo invalida a URL anterior.
 */
export async function gerarUrlWebhookOmie(): Promise<string> {
  const tenant = await exigirTenantAdmin();
  const token = gerarTokenWebhook();
  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { omieWebhookTokenHash: hashToken(token) },
  });
  return `${urlPublica()}/api/omie/webhook/${token}`;
}
