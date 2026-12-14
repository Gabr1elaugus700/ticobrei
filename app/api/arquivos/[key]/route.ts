import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";

export const dynamic = "force-dynamic";

/**
 * Serve um arquivo do storage (PDF do contrato) ao operador autenticado do
 * tenant dono. É o `getUrl` da interface de storage (§9) na v1 em banco.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string }> }
): Promise<Response> {
  const session = await auth();
  if (!session?.user) return new Response("não autenticado", { status: 401 });

  const tenant = await getTenantAtual();
  if (!tenant) return new Response("sessão inválida", { status: 401 });

  const raw = (await params).key;
  let key = raw;
  try {
    key = decodeURIComponent(raw);
  } catch {
    // mantém o valor cru
  }

  let file = await prisma.storedFile.findUnique({ where: { key } });
  if (!file && key !== raw) {
    file = await prisma.storedFile.findUnique({ where: { key: raw } });
  }
  if (!file || file.tenantId !== tenant.id) {
    return new Response("arquivo não encontrado", { status: 404 });
  }

  const nome = file.key.split("/").pop() || "arquivo.pdf";
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${nome}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
