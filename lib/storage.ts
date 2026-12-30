import { prisma } from "./prisma";

/**
 * Interface de storage dos arquivos do onboarding (PDFs do contrato) — spec §9.
 *
 * A v1 guarda os bytes no próprio banco (`dbStorage`). O destino final é o
 * Google Drive; como tudo passa por esta interface, trocar a implementação
 * não toca no resto do fluxo (RF-36 / RF-37).
 */
export interface Storage {
  /** Grava (ou sobrescreve) o arquivo sob `key`. */
  put(key: string, bytes: Buffer, opts: PutOpts): Promise<void>;
  /** Lê os bytes do arquivo, ou null se não existir. */
  get(key: string): Promise<Buffer | null>;
  /** URL pela qual o operador baixa o arquivo (rota autenticada do portal). */
  getUrl(key: string): string;
}

export type PutOpts = { tenantId: string; contentType?: string };

/** Chaves canônicas dos artefatos de um onboarding. */
export function contratoKey(onboardingId: string): string {
  return `onboarding/${onboardingId}/contrato.pdf`;
}

export function assinadoKey(onboardingId: string): string {
  return `onboarding/${onboardingId}/contrato-assinado.pdf`;
}

export function termoKey(onboardingId: string): string {
  return `onboarding/${onboardingId}/Termo_Transferencia.pdf`;
}

export function notificacaoKey(onboardingId: string): string {
  return `onboarding/${onboardingId}/Notificacao_Encerramento.pdf`;
}

/** Implementação v1: bytes no Postgres (modelo StoredFile). */
export const dbStorage: Storage = {
  async put(key, bytes, opts) {
    const contentType = opts.contentType ?? "application/pdf";
    // Prisma `Bytes` espera Uint8Array sobre ArrayBuffer (não o Buffer do Node).
    const data = new Uint8Array(bytes);
    await prisma.storedFile.upsert({
      where: { key },
      update: { bytes: data, contentType, tenantId: opts.tenantId },
      create: { key, bytes: data, contentType, tenantId: opts.tenantId },
    });
  },

  async get(key) {
    const file = await prisma.storedFile.findUnique({ where: { key } });
    return file ? Buffer.from(file.bytes) : null;
  },

  getUrl(key) {
    return `/api/arquivos/${encodeURIComponent(key)}`;
  },
};

/** Storage em uso (ponto único para trocar a implementação). */
export const storage: Storage = dbStorage;
