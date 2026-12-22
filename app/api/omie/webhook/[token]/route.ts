import { prisma } from "@/lib/prisma";
import { log } from "@/lib/log";
import { credenciaisOmie } from "@/lib/creds";
import { hashToken, lerAviso } from "@/lib/omie-webhook";

export const dynamic = "force-dynamic";

/**
 * Webhook da Omie. Só grava o aviso e responde: a Omie espera no máximo 7s e
 * uma falha bloqueia os avisos seguintes. Por isso, aviso sem interesse também
 * recebe 200. Erro de banco sobe como 500, para a Omie tentar de novo.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
): Promise<Response> {
  const { token } = await params;
  const tenant = await prisma.tenant.findFirst({
    where: { omieWebhookTokenHash: hashToken(token) },
  });
  if (!tenant) {
    log.warn("aviso da Omie com token desconhecido");
    return new Response("não encontrado", { status: 404 });
  }
  if (!tenant.loteDoDia) return new Response("ok");

  // O Postgres não aceita o caractere nulo em texto.
  const corpo = (await req.text()).replaceAll("\0", "");
  const aviso = lerAviso(corpo, credenciaisOmie(tenant).appKey);

  // Aviso repetido é descartado pelo índice único (escritório + chave).
  const { count } = await prisma.omieEvento.createMany({
    data: [{ tenantId: tenant.id, corpo, ...aviso }],
    skipDuplicates: true,
  });
  log.info(
    {
      tenantId: tenant.id,
      topico: aviso.topico,
      status: aviso.status,
      motivo: aviso.motivo,
      repetido: count === 0,
    },
    "aviso da Omie recebido"
  );
  return new Response("ok");
}
