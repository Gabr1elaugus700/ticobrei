import type { EvolutionCreds } from "./creds";

/**
 * Cliente da Evolution API (WhatsApp). Espelha as chamadas do fluxo n8n:
 *   POST {base}/message/sendText/{instance}
 *   POST {base}/message/sendMedia/{instance}
 * Header de autenticação: apikey.
 */

async function evoCall(
  creds: EvolutionCreds,
  path: string,
  body: Record<string, unknown>
): Promise<unknown> {
  const base = creds.baseUrl.replace(/\/+$/, "");
  const url = `${base}/message/${path}/${creds.instance}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: creds.apiKey,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Evolution ${path}: HTTP ${res.status} ${txt.slice(0, 200)}`);
  }
  return res.json().catch(() => null);
}

export function enviarTexto(
  creds: EvolutionCreds,
  numero: string,
  texto: string
): Promise<unknown> {
  return evoCall(creds, "sendText", { number: numero, text: texto });
}

export function enviarDocumento(
  creds: EvolutionCreds,
  numero: string,
  mediaUrl: string,
  fileName: string
): Promise<unknown> {
  return evoCall(creds, "sendMedia", {
    number: numero,
    mediatype: "document",
    media: mediaUrl,
    fileName,
  });
}
