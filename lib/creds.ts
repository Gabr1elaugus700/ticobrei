import { decrypt } from "./crypto";
import type { OmieCreds } from "./omie";
import { type ClicksignAmbiente, type ClicksignCreds } from "./clicksign";

/**
 * Descriptografia das credenciais de um tenant.
 * Fica separado de tenant.ts (que depende do Auth.js) para poder ser
 * usado também pelo worker, fora do runtime do Next.
 */

type TenantOmie = { omieAppKey: string; omieAppSecret: string };
type TenantEvolution = {
  evolutionBaseUrl: string;
  evolutionInstance: string;
  evolutionApiKey: string;
};

export type EvolutionCreds = {
  baseUrl: string;
  instance: string;
  apiKey: string;
};

export function credenciaisOmie(t: TenantOmie): OmieCreds {
  return {
    appKey: decrypt(t.omieAppKey),
    appSecret: decrypt(t.omieAppSecret),
  };
}

export function credenciaisEvolution(t: TenantEvolution): EvolutionCreds {
  return {
    baseUrl: t.evolutionBaseUrl,
    instance: t.evolutionInstance,
    apiKey: decrypt(t.evolutionApiKey),
  };
}

type TenantClicksign = {
  clicksignToken: string | null;
  clicksignAmbiente: string;
};

/** Credenciais ClickSign do tenant (token decifrado + ambiente). */
export function credenciaisClicksign(t: TenantClicksign): ClicksignCreds {
  if (!t.clicksignToken) {
    throw new Error("ClickSign não configurado neste escritório.");
  }
  const ambiente: ClicksignAmbiente =
    t.clicksignAmbiente === "producao" ? "producao" : "sandbox";
  return { token: decrypt(t.clicksignToken), ambiente };
}

/** Decifra o segredo HMAC do webhook ClickSign do tenant. */
export function segredoWebhookClicksign(tokenCifrado: string): string {
  return decrypt(tokenCifrado);
}
