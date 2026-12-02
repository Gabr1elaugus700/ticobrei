import { decrypt } from "./crypto";
import type { OmieCreds } from "./omie";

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
