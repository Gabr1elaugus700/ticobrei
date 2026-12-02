import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { decrypt } from "@/lib/crypto";
import type { OmieCreds } from "@/lib/omie";

/** Tenant do usuário logado (ou null se não houver sessão/tenant). */
export async function getTenantAtual() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)
    ?.tenantId;
  if (!tenantId) return null;
  return prisma.tenant.findUnique({ where: { id: tenantId } });
}

type TenantComCreds = { omieAppKey: string; omieAppSecret: string };

/** Descriptografa as credenciais da Omie de um tenant. */
export function credenciaisOmie(tenant: TenantComCreds): OmieCreds {
  return {
    appKey: decrypt(tenant.omieAppKey),
    appSecret: decrypt(tenant.omieAppSecret),
  };
}
