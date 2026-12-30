import { beforeEach, describe, expect, it, vi } from "vitest";

/** Contrato em memória no lugar do banco; serviços externos são simulados. */
const { onb, clicksign } = vi.hoisted(() => ({
  onb: {} as Record<string, unknown>,
  clicksign: { criarEnvelope: vi.fn(), notificarEnvelope: vi.fn() },
}));

vi.mock("../prisma", () => ({
  prisma: {
    onboarding: {
      findUnique: async () => ({ ...onb }),
      update: async ({ data }: { data: object }) => Object.assign(onb, data),
    },
  },
}));
vi.mock("../queue", () => ({}));
vi.mock("../creds", () => ({ credenciaisClicksign: () => ({}), credenciaisOmie: () => ({}) }));
vi.mock("../migracao/envio", () => ({ iniciarMigracao: async () => {} }));
vi.mock("./evento", () => ({ logEventoOnboarding: async () => {} }));
vi.mock("../storage", () => ({ storage: { get: async () => Buffer.from("pdf") } }));
vi.mock("../log", () => ({ log: { info() {}, warn() {}, error() {} } }));
vi.mock("../clicksign", () => ({
  ClicksignError: class extends Error {},
  ...clicksign,
  adicionarDocumento: async () => "doc",
  adicionarSignatario: async () => "sig",
  criarRequisitos: async () => {},
  ativarEnvelope: async () => {},
  normalizarTelefone: () => "",
}));

import { avancarOnboarding } from "./processo";
import { EST } from "./status";

beforeEach(() => {
  for (const k of Object.keys(onb)) delete onb[k];
  Object.assign(onb, { id: "o1", numero: "2026/1", status: EST.contratoGerado, pdfContratoKey: "k" });
  clicksign.criarEnvelope.mockReset().mockImplementation(async () => {
    await new Promise((r) => setTimeout(r, 5));
    return "env";
  });
  clicksign.notificarEnvelope.mockReset();
});

describe("avancarOnboarding com jobs repetidos", () => {
  it("cria um envelope e notifica o cliente uma vez só", async () => {
    await Promise.all([
      avancarOnboarding("o1", EST.contratoGerado),
      avancarOnboarding("o1", EST.contratoGerado),
    ]);
    expect(clicksign.criarEnvelope).toHaveBeenCalledTimes(1);
    expect(clicksign.notificarEnvelope).toHaveBeenCalledTimes(1);
    expect(onb.status).toBe(EST.aguardandoAssinatura);
  });

  it("o repetido não tenta de novo o passo que acabou de falhar", async () => {
    clicksign.criarEnvelope.mockRejectedValue(new Error("fora do ar"));
    await avancarOnboarding("o1", EST.contratoGerado);
    await avancarOnboarding("o1", EST.contratoGerado);
    expect(clicksign.criarEnvelope).toHaveBeenCalledTimes(1);
    expect(onb.status).toBe(EST.erroClicksign);
  });

  it("reprocessar depois do erro continua funcionando", async () => {
    onb.status = EST.erroClicksign;
    await avancarOnboarding("o1", EST.erroClicksign);
    expect(onb.status).toBe(EST.aguardandoAssinatura);
  });

  it("job antigo, sem status, ainda é processado uma vez", async () => {
    await Promise.all([avancarOnboarding("o1"), avancarOnboarding("o1", EST.contratoGerado)]);
    expect(clicksign.notificarEnvelope).toHaveBeenCalledTimes(1);
  });
});
