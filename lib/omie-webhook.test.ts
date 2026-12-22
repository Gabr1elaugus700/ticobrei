import { describe, expect, it } from "vitest";
import { gerarTokenWebhook, hashToken, lerAviso } from "@/lib/omie-webhook";

const APP_KEY = "123";
const aviso = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    messageId: "m1",
    topic: "Financas.ContaReceber.BoletoGerado",
    appKey: APP_KEY,
    ...extra,
  });

describe("lerAviso", () => {
  it("aceita um tópico de interesse", () => {
    expect(lerAviso(aviso(), APP_KEY)).toEqual({
      chave: "msg:m1",
      topico: "Financas.ContaReceber.BoletoGerado",
      status: "pendente",
      motivo: null,
    });
  });

  it("aceita appKey numérico e a ausência dele", () => {
    expect(lerAviso(aviso({ appKey: 123 }), APP_KEY).status).toBe("pendente");
    expect(lerAviso(aviso({ appKey: undefined }), APP_KEY).status).toBe("pendente");
  });

  it("ignora appKey de outra conta sem ocupar o id da mensagem", () => {
    const r = lerAviso(aviso({ appKey: "999" }), APP_KEY);
    expect(r.motivo).toBe("appKey de outra conta");
    expect(r.chave).toMatch(/^sha256:/);
  });

  it("ignora tópico sem interesse, preservando o nome", () => {
    expect(lerAviso(aviso({ topic: "Produto.Incluido" }), APP_KEY)).toMatchObject({
      topico: "Produto.Incluido",
      status: "ignorado",
    });
  });

  it("ignora corpo inválido sem lançar", () => {
    for (const corpo of ["", "{", "null", "[]", '"x"', '{"ping":"omie"}']) {
      expect(lerAviso(corpo, APP_KEY).status).toBe("ignorado");
    }
  });

  it("sem id da mensagem, usa o hash do corpo como chave", () => {
    const a = lerAviso(aviso({ messageId: undefined }), APP_KEY).chave;
    const b = lerAviso(aviso({ messageId: undefined }), APP_KEY).chave;
    const c = lerAviso(aviso({ messageId: undefined, event: 1 }), APP_KEY).chave;
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe("token do webhook", () => {
  it("é aleatório, cabe na URL e tem hash estável", () => {
    const t = gerarTokenWebhook();
    expect(t).toMatch(/^[\w-]{43}$/);
    expect(t).not.toBe(gerarTokenWebhook());
    expect(hashToken(t)).toBe(hashToken(t));
  });
});
