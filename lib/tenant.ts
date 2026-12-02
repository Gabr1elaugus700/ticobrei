import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

/** Tenant do usuário logado (ou null se não houver sessão/tenant). */
export async function getTenantAtual() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)
    ?.tenantId;
  if (!tenantId) return null;
  return prisma.tenant.findUnique({ where: { id: tenantId } });
}

export { credenciaisOmie, credenciaisEvolution } from "@/lib/creds";
