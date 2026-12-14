"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { encrypt } from "@/lib/crypto";
import { normalizarAmbiente } from "@/lib/clicksign";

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

const schema = z.object({
  nome: z.string().min(1),
  evolutionBaseUrl: z.string().min(1),
  evolutionInstance: z.string().min(1),
  mensagemTemplate: z.string().min(1),
  corPrimaria: z.string().min(1),
  whatsappAdmin: z.string().optional(),
  // Segredos: só atualizam quando preenchidos.
  omieAppKey: z.string().optional(),
  omieAppSecret: z.string().optional(),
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
    evolutionInstance: d.evolutionInstance,
    mensagemTemplate: d.mensagemTemplate,
    corPrimaria: d.corPrimaria,
    whatsappAdmin: d.whatsappAdmin?.trim() || null,
  };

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
  if (d.clicksignAmbiente)
    data.clicksignAmbiente = normalizarAmbiente(d.clicksignAmbiente);

  // Molde do contrato (não secreto): atualiza sempre (permite limpar).
  data.omieContratoCodServico = d.omieContratoCodServico?.trim() || null;
  data.omieContratoContaCorrente = d.omieContratoContaCorrente?.trim() || null;
  data.omieContratoCategoria = d.omieContratoCategoria?.trim() || null;
  data.omieContratoTipoVencimento = d.omieContratoTipoVencimento?.trim() || null;

  await prisma.tenant.update({ where: { id: tenant.id }, data });

  redirect("/config?ok=1");
}
