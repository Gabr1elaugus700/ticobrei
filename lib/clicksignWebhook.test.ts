import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Rota do webhook com banco, fila e log simulados; o HMAC é o de verdade. */
const { onb, enfileirar, warn } = vi.hoisted(() => ({
  onb: {} as Record<string, unknown>,
  enfileirar: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    onboarding: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === onb.id ? { ...onb } : null,
      update: async ({ data }: { data: object }) => Object.assign(onb, data),
    },
    onboardingEvent: { create: async () => ({}) },
  },
}));
vi.mock("@/lib/crypto", () => ({ decrypt: (v: string) => v }));
vi.mock("@/lib/queue", () => ({ enfileirarOnboarding: enfileirar }));
vi.mock("@/lib/log", async (original) => ({
  ...(await original<typeof import("@/lib/log")>()),
  log: { warn },
}));

import { POST } from "@/app/api/clicksign/webhook/route";
import { EST } from "@/lib/onboarding/status";

const SEGREDO = "segredo-do-tenant";
const KEY = "0a1b2c3d-0000-4000-8000-000000000001";

function avisar(evento: string, metadata: object, segredo = SEGREDO): Promise<Response> {
  const body = JSON.stringify({
    event: { name: evento, data: { signer: { email: "joao@acme.com" } } },
    document: { key: KEY, status: "closed", metadata },
  });
  const hmac = crypto.createHmac("sha256", segredo).update(body).digest("hex");
  return POST(
    new Request("http://localhost/api/clicksign/webhook", {
      method: "POST",
      headers: { "Content-Hmac": `sha256=${hmac}` },
      body,
    })
  );
}

beforeEach(() => {
  Object.assign(onb, {
    id: "o1",
    status: EST.aguardandoAssinatura,
    tenant: { clicksignWebhookSecret: SEGREDO },
  });
  enfileirar.mockReset();
  warn.mockReset();
});

describe("webhook da ClickSign", () => {
  it("document_closed tira o contrato de aguardando_assinatura", async () => {
    const res = await avisar("document_closed", { onboardingId: "o1" });
    expect(res.status).toBe(200);
    expect(onb.status).toBe(EST.assinado);
    expect(enfileirar).toHaveBeenCalledExactlyOnceWith("o1", EST.assinado);
  });

  it("auto_close não avança: o PDF assinado pode não estar pronto", async () => {
    const res = await avisar("auto_close", { onboardingId: "o1" });
    expect(res.status).toBe(200);
    expect(onb.status).toBe(EST.aguardandoAssinatura);
    expect(enfileirar).not.toHaveBeenCalled();
  });

  it("recusa HMAC inválido", async () => {
    const res = await avisar("document_closed", { onboardingId: "o1" }, "outro");
    expect(res.status).toBe(401);
    expect(onb.status).toBe(EST.aguardandoAssinatura);
    expect(enfileirar).not.toHaveBeenCalled();
  });

  it("registra o aviso sem identificador, sem dados do cliente", async () => {
    const res = await avisar("document_closed", {});
    expect(res.status).toBe(202);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      { evento: "document_closed", documentKey: KEY },
      "aviso da ClickSign sem onboardingId"
    );
  });
});
