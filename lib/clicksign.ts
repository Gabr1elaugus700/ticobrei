import crypto from "crypto";
import { digits, formatarCpf } from "@/lib/format";

/**
 * Cliente da API ClickSign v3 ("envelopes"), chamado só no servidor — o token
 * nunca chega ao browser. Formato JSON:API: corpo `{ data: { type, attributes,
 * relationships } }`. Auth por header `Authorization: <token>` cru (sem
 * "Bearer"); `Content-Type`/`Accept` = `application/vnd.api+json`. (spec §6)
 */

export type ClicksignAmbiente = "sandbox" | "producao";

export type ClicksignCreds = { token: string; ambiente: ClicksignAmbiente };

/** Coerção do ambiente salvo (string livre) para o união tipado. */
export function normalizarAmbiente(
  v: string | null | undefined
): ClicksignAmbiente {
  return v === "producao" ? "producao" : "sandbox";
}

/** Host por ambiente (sandbox não tem validade jurídica). */
export function clicksignHost(ambiente: ClicksignAmbiente): string {
  return ambiente === "producao"
    ? "https://app.clicksign.com"
    : "https://sandbox.clicksign.com";
}

/** Erro de API ClickSign (mantém status e um trecho do corpo, sem o token). */
export class ClicksignError extends Error {
  constructor(
    public operacao: string,
    public status: number,
    public detalhe?: string
  ) {
    super(`ClickSign ${operacao}: HTTP ${status}${detalhe ? ` — ${detalhe}` : ""}`);
    this.name = "ClicksignError";
  }
}

// ---------------------------------------------------------------------------
// Builders puros (corpo JSON:API) — seams de teste, sem rede.
// ---------------------------------------------------------------------------

/** RF-18: criar envelope. */
export function envelopeBody(args: {
  nome: string;
  onboardingId: string;
  tenantId: string;
}): object {
  return {
    data: {
      type: "envelopes",
      attributes: {
        name: args.nome,
        locale: "pt-BR",
        auto_close: true,
        block_after_refusal: true,
        metadata: { onboardingId: args.onboardingId, tenantId: args.tenantId },
      },
    },
  };
}

/**
 * RF-19: adicionar documento por upload (base64 com prefixo data URI). A
 * `metadata` do documento, e não a do envelope, volta nos avisos do webhook.
 */
export function documentBody(args: {
  filename: string;
  pdfBase64: string;
  onboardingId: string;
  tenantId: string;
}): object {
  return {
    data: {
      type: "documents",
      attributes: {
        filename: args.filename,
        content_base64: `data:application/pdf;base64,${args.pdfBase64}`,
        metadata: { onboardingId: args.onboardingId, tenantId: args.tenantId },
      },
    },
  };
}

/** RF-20: adicionar o signatário (o cliente). Notifica por WhatsApp + e-mail. */
export function signerBody(args: {
  nome: string;
  email: string;
  telefone: string; // DDD + número, só dígitos
  cpf: string; // só dígitos — mascarado para a ClickSign (000.000.000-00)
}): object {
  return {
    data: {
      type: "signers",
      attributes: {
        name: args.nome,
        email: args.email,
        phone_number: args.telefone,
        has_documentation: true,
        documentation: formatarCpf(args.cpf),
        communicate_events: {
          signature_request: "whatsapp",
          document_signed: "whatsapp",
        },
      },
    },
  };
}

/** RF-21: requisito de assinatura (relaciona documento + signatário). */
export function requisitoAssinarBody(documentId: string, signerId: string): object {
  return {
    data: {
      type: "requirements",
      attributes: { action: "agree", role: "sign" },
      relationships: {
        document: { data: { type: "documents", id: documentId } },
        signer: { data: { type: "signers", id: signerId } },
      },
    },
  };
}

/** RF-21: requisito de autenticação por e-mail. */
export function requisitoAutenticarBody(
  documentId: string,
  signerId: string
): object {
  return {
    data: {
      type: "requirements",
      attributes: { action: "provide_evidence", auth: "email" },
      relationships: {
        document: { data: { type: "documents", id: documentId } },
        signer: { data: { type: "signers", id: signerId } },
      },
    },
  };
}

/** RF-22: ativar o envelope (status running). */
export function ativarBody(envelopeId: string): object {
  return {
    data: { id: envelopeId, type: "envelopes", attributes: { status: "running" } },
  };
}

/** RF-23: notificar os signatários (ativar não envia sozinho). */
export function notificacaoBody(): object {
  return { data: { type: "notifications", attributes: {} } };
}

/** RF-25: registrar o webhook da conta (1 por endpoint). */
export function webhookBody(endpoint: string): object {
  return {
    data: {
      type: "webhooks",
      attributes: {
        endpoint,
        status: "active",
        events: ["document_closed", "auto_close", "refusal"],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Verificação do webhook (HMAC) — RF-26.
// ---------------------------------------------------------------------------

/**
 * Verifica a assinatura HMAC-SHA256 do webhook sobre o corpo **cru**.
 * ClickSign envia no header `Content-Hmac` o valor `sha256=<hex>` (doc oficial
 * v3 "Segurança de webhooks"). Comparação em tempo constante; nunca loga o
 * segredo.
 */
export function verificarHmac(
  secret: string,
  rawBody: string,
  assinatura: string | null | undefined
): boolean {
  if (!secret || !assinatura) return false;
  const esperado = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");
  const recebido = assinatura.trim().replace(/^sha256=/i, "");
  const a = Buffer.from(esperado, "hex");
  const b = Buffer.from(recebido, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Extração do payload do webhook — RF-26. Pela documentação, o aviso é
// `{ event: { name }, document: { key, metadata } }`.
// 🔎 Falta confirmar com um evento real no sandbox; os outros caminhos ficam
// como alternativa.
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Acha o onboardingId gravado em `metadata` ao adicionar o documento. */
export function extrairOnboardingId(payload: unknown): string | null {
  const p = payload as any;
  return (
    p?.document?.metadata?.onboardingId ??
    p?.data?.metadata?.onboardingId ??
    p?.metadata?.onboardingId ??
    p?.envelope?.metadata?.onboardingId ??
    p?.data?.envelope?.metadata?.onboardingId ??
    p?.data?.attributes?.metadata?.onboardingId ??
    null
  );
}

/** Nome do evento do webhook (ex.: document_closed, auto_close, refusal). */
export function extrairEventoWebhook(payload: unknown): string | null {
  const p = payload as any;
  const nome = p?.event?.name ?? p?.event ?? p?.data?.event ?? p?.type ?? null;
  return typeof nome === "string" ? nome : null;
}

/** Chave do documento no aviso; ignora o que não for um UUID. */
export function extrairDocumentKey(payload: unknown): string | null {
  const key = (payload as any)?.document?.key;
  return typeof key === "string" && /^[0-9a-f-]{36}$/i.test(key) ? key : null;
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Normalizadores.
// ---------------------------------------------------------------------------

/** Telefone no formato que o ClickSign espera: DDD + número, só dígitos. */
export function normalizarTelefone(ddd: string, numero: string): string {
  return `${digits(ddd)}${digits(numero)}`;
}

// ---------------------------------------------------------------------------
// HTTP.
// ---------------------------------------------------------------------------

async function csCall(
  creds: ClicksignCreds,
  operacao: string,
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: object
): Promise<Record<string, unknown>> {
  const url = `${clicksignHost(creds.ambiente)}/api/v3${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: creds.token,
      "Content-Type": "application/vnd.api+json",
      Accept: "application/vnd.api+json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new ClicksignError(operacao, res.status, txt.slice(0, 300));
  }
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

/** Lê `data.id` da resposta JSON:API. */
function lerId(resp: Record<string, unknown>): string {
  const data = resp.data as { id?: string } | undefined;
  if (!data?.id) throw new Error("Resposta ClickSign sem data.id.");
  return data.id;
}

/** RF-18 → devolve o envelopeId. */
export async function criarEnvelope(
  creds: ClicksignCreds,
  args: { nome: string; onboardingId: string; tenantId: string }
): Promise<string> {
  return lerId(
    await csCall(creds, "criar envelope", "POST", "/envelopes", envelopeBody(args))
  );
}

/** RF-19 → devolve o documentId. */
export async function adicionarDocumento(
  creds: ClicksignCreds,
  envelopeId: string,
  args: { filename: string; pdfBase64: string; onboardingId: string; tenantId: string }
): Promise<string> {
  return lerId(
    await csCall(
      creds,
      "adicionar documento",
      "POST",
      `/envelopes/${envelopeId}/documents`,
      documentBody(args)
    )
  );
}

/** RF-20 → devolve o signerId. */
export async function adicionarSignatario(
  creds: ClicksignCreds,
  envelopeId: string,
  args: { nome: string; email: string; telefone: string; cpf: string }
): Promise<string> {
  return lerId(
    await csCall(
      creds,
      "adicionar signatário",
      "POST",
      `/envelopes/${envelopeId}/signers`,
      signerBody(args)
    )
  );
}

/** RF-21: cria os dois requisitos (assinar + autenticar). */
export async function criarRequisitos(
  creds: ClicksignCreds,
  envelopeId: string,
  documentId: string,
  signerId: string
): Promise<void> {
  await csCall(
    creds,
    "requisito assinar",
    "POST",
    `/envelopes/${envelopeId}/requirements`,
    requisitoAssinarBody(documentId, signerId)
  );
  await csCall(
    creds,
    "requisito autenticar",
    "POST",
    `/envelopes/${envelopeId}/requirements`,
    requisitoAutenticarBody(documentId, signerId)
  );
}

/** RF-22: ativa o envelope. */
export async function ativarEnvelope(
  creds: ClicksignCreds,
  envelopeId: string
): Promise<void> {
  await csCall(
    creds,
    "ativar envelope",
    "PATCH",
    `/envelopes/${envelopeId}`,
    ativarBody(envelopeId)
  );
}

/** RF-23: dispara as notificações aos signatários. */
export async function notificarEnvelope(
  creds: ClicksignCreds,
  envelopeId: string
): Promise<void> {
  await csCall(
    creds,
    "notificar",
    "POST",
    `/envelopes/${envelopeId}/notifications`,
    notificacaoBody()
  );
}

/** RF-25: registra o webhook da conta; devolve id + secret (HMAC). */
export async function criarWebhook(
  creds: ClicksignCreds,
  endpoint: string
): Promise<{ id: string; secret: string }> {
  const resp = await csCall(creds, "criar webhook", "POST", "/webhooks", webhookBody(endpoint));
  const data = resp.data as
    | { id?: string; attributes?: { secret?: string } }
    | undefined;
  // 🔎 Confirmar no portal onde vem o secret (attributes.secret).
  return { id: data?.id ?? "", secret: data?.attributes?.secret ?? "" };
}

/**
 * RF-27: baixa o PDF assinado. O detalhe do documento traz
 * `data.links.files.signed` (link temporário, expira em ~5 min → baixar na
 * hora do evento).
 */
export async function baixarPdfAssinado(
  creds: ClicksignCreds,
  envelopeId: string,
  documentId: string
): Promise<Buffer> {
  const resp = await csCall(
    creds,
    "detalhe do documento",
    "GET",
    `/envelopes/${envelopeId}/documents/${documentId}`
  );
  const data = resp.data as
    | { links?: { files?: { signed?: string } } }
    | undefined;
  const link = data?.links?.files?.signed;
  if (!link) {
    throw new Error("Documento assinado ainda não disponível (sem link).");
  }
  const res = await fetch(link, { cache: "no-store" });
  if (!res.ok) {
    throw new ClicksignError("baixar PDF assinado", res.status);
  }
  return Buffer.from(await res.arrayBuffer());
}
