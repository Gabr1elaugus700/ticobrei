import { prisma } from "@/lib/prisma";
import { decrypt } from "@/lib/crypto";
import {
  verificarHmac,
  extrairOnboardingId,
  extrairEventoWebhook,
  extrairDocumentKey,
} from "@/lib/clicksign";
import { log, mascarar } from "@/lib/log";
import { enfileirarOnboarding } from "@/lib/queue";
import { EST, JA_PROCESSADO } from "@/lib/onboarding/status";

export const dynamic = "force-dynamic";

/**
 * Webhook do ClickSign (RF-26). Roteia o evento ao onboarding por
 * `document.metadata.onboardingId`, verifica o HMAC com o segredo do tenant sobre o
 * corpo cru e avança a máquina de estados:
 *  - document_closed → `assinado` (dispara a parte Omie);
 *  - auto_close → sem ação: vem logo após a última assinatura, quando o PDF
 *    assinado pode ainda não estar pronto;
 *  - refusal → `erro_assinatura` (operador decide reenviar).
 */
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  const onboardingId = extrairOnboardingId(body);
  if (!onboardingId) {
    // Sem roteamento possível: aceita e ignora (não é erro do ClickSign). O
    // aviso ainda não foi autenticado: só o evento e a chave vão para o log.
    const evento = extrairEventoWebhook(body);
    log.warn(
      {
        evento: evento && mascarar(evento.slice(0, 60)),
        documentKey: extrairDocumentKey(body),
      },
      "aviso da ClickSign sem onboardingId"
    );
    return new Response("sem onboardingId", { status: 202 });
  }

  const onb = await prisma.onboarding.findUnique({
    where: { id: onboardingId },
    include: { tenant: true },
  });
  if (!onb) return new Response("onboarding não encontrado", { status: 404 });

  // Verificação HMAC com o segredo do tenant sobre o corpo cru.
  const secretEnc = onb.tenant.clicksignWebhookSecret;
  if (!secretEnc) {
    return new Response("webhook não configurado", { status: 400 });
  }
  // ClickSign assina com `Content-Hmac: sha256=<hex>` (HMAC-SHA256 do corpo
  // cru) — doc oficial v3 "Segurança de webhooks". Header é case-insensitive.
  const assinatura = req.headers.get("content-hmac");
  if (!verificarHmac(decrypt(secretEnc), raw, assinatura)) {
    return new Response("assinatura inválida", { status: 401 });
  }

  const evento = extrairEventoWebhook(body);

  if (evento === "document_closed") {
    // Só avança se ainda não passou pela Omie (idempotente contra reentregas).
    if (!JA_PROCESSADO.has(onb.status)) {
      await prisma.onboarding.update({
        where: { id: onb.id },
        data: { status: EST.assinado, erroMsg: null },
      });
      await prisma.onboardingEvent.create({
        data: {
          onboardingId: onb.id,
          tipo: "assinado",
          mensagem: `Assinatura concluída (webhook: ${evento}).`,
        },
      });
      await enfileirarOnboarding(onb.id, EST.assinado);
    }
  } else if (evento === "refusal") {
    await prisma.onboarding.update({
      where: { id: onb.id },
      data: { status: EST.erroAssinatura, erroMsg: "Assinatura recusada pelo cliente." },
    });
    await prisma.onboardingEvent.create({
      data: {
        onboardingId: onb.id,
        tipo: "erro_assinatura",
        mensagem: "Assinatura recusada pelo cliente.",
      },
    });
  }
  // Outros eventos: reconhecidos sem ação.

  return new Response("ok", { status: 200 });
}
