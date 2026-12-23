import { getTenantAtual, credenciaisEvolution } from "@/lib/tenant";
import { consultarStatus, temInstancia } from "@/lib/whatsapp";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Status do WhatsApp do escritório logado; `null` se não há instância configurada. */
export async function GET(): Promise<Response> {
  const tenant = await getTenantAtual();
  if (!tenant) return new Response("não autorizado", { status: 401 });
  if (!temInstancia(tenant)) return Response.json({ status: null });

  try {
    return Response.json({ status: await consultarStatus(credenciaisEvolution(tenant)) });
  } catch (e) {
    log.warn({ err: e, tenantId: tenant.id }, "falha ao consultar o WhatsApp");
    return Response.json({ status: "indisponivel" });
  }
}
