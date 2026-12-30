import type { EvolutionCreds } from "./creds";

/**
 * Cliente da Evolution API (WhatsApp). Espelha as chamadas do fluxo n8n:
 *   POST {base}/message/sendText/{instance}
 *   POST {base}/message/sendMedia/{instance}
 * Header de autenticação: apikey.
 */

/** Resposta de erro da Evolution. O corpo fica na mensagem, que só vai para o log. */
export class EvolutionError extends Error {
  readonly numeroInexistente: boolean;
  constructor(
    path: string,
    readonly status: number,
    corpo: string
  ) {
    super(`Evolution ${path}: HTTP ${status} ${corpo.slice(0, 200)}`);
    this.name = "EvolutionError";
    this.numeroInexistente = /"exists"\s*:\s*false/.test(corpo);
  }
}

async function evoCall(
  creds: EvolutionCreds,
  path: string,
  body: Record<string, unknown>,
  limiteMs?: number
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
    ...(limiteMs ? { signal: AbortSignal.timeout(limiteMs) } : {}),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new EvolutionError(path, res.status, txt);
  }
  return res.json().catch(() => null);
}

export function enviarTexto(
  creds: EvolutionCreds,
  numero: string,
  texto: string,
  limiteMs?: number
): Promise<unknown> {
  return evoCall(creds, "sendText", { number: numero, text: texto }, limiteMs);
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

/** Envia um PDF gerado pelo portal, em base64: ele não tem URL pública. */
export function enviarPdf(
  creds: EvolutionCreds,
  numero: string,
  pdf: Buffer,
  fileName: string,
  limiteMs?: number
): Promise<unknown> {
  return evoCall(
    creds,
    "sendMedia",
    {
      number: numero,
      mediatype: "document",
      mimetype: "application/pdf",
      media: pdf.toString("base64"),
      fileName,
    },
    limiteMs
  );
}
