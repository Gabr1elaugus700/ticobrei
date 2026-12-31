import { describe, it, expect } from "vitest";
import crypto from "crypto";
import {
  clicksignHost,
  envelopeBody,
  extrairOnboardingId,
  extrairEventoWebhook,
  extrairDocumentKey,
  documentBody,
  signerBody,
  requisitoAssinarBody,
  requisitoAutenticarBody,
  ativarBody,
  notificacaoBody,
  webhookBody,
  verificarHmac,
  normalizarTelefone,
} from "@/lib/clicksign";

describe("clicksignHost", () => {
  it("usa o host de produção só em 'producao'", () => {
    expect(clicksignHost("producao")).toBe("https://app.clicksign.com");
    expect(clicksignHost("sandbox")).toBe("https://sandbox.clicksign.com");
  });
});

describe("envelopeBody", () => {
  it("monta o envelope com metadata de roteamento do webhook", () => {
    const b = envelopeBody({
      nome: "Contrato 2026/00001 - ACME",
      onboardingId: "onb_1",
      tenantId: "ten_1",
    }) as { data: { type: string; attributes: Record<string, unknown> } };
    expect(b.data.type).toBe("envelopes");
    expect(b.data.attributes.name).toBe("Contrato 2026/00001 - ACME");
    expect(b.data.attributes.locale).toBe("pt-BR");
    expect(b.data.attributes.auto_close).toBe(true);
    expect(b.data.attributes.block_after_refusal).toBe(true);
    expect(b.data.attributes.metadata).toEqual({
      onboardingId: "onb_1",
      tenantId: "ten_1",
    });
  });
});

describe("documentBody", () => {
  it("prefixa o base64 com o data URI de PDF e leva a metadata do webhook", () => {
    const b = documentBody({
      filename: "contrato-2026-00001.pdf",
      pdfBase64: "QUJD",
      onboardingId: "onb_1",
      tenantId: "ten_1",
    }) as {
      data: { attributes: { filename: string; content_base64: string; metadata: object } };
    };
    expect(b.data.attributes.filename).toBe("contrato-2026-00001.pdf");
    expect(b.data.attributes.content_base64).toBe(
      "data:application/pdf;base64,QUJD"
    );
    expect(b.data.attributes.metadata).toEqual({ onboardingId: "onb_1", tenantId: "ten_1" });
  });
});

describe("signerBody", () => {
  it("exige CPF (com máscara) e notifica por WhatsApp", () => {
    const b = signerBody({
      nome: "João da Silva",
      email: "joao@acme.com",
      telefone: "44999990000",
      cpf: "12345678909",
    }) as { data: { attributes: Record<string, unknown> } };
    const a = b.data.attributes;
    expect(a.name).toBe("João da Silva");
    expect(a.email).toBe("joao@acme.com");
    expect(a.phone_number).toBe("44999990000");
    expect(a.has_documentation).toBe(true);
    // A ClickSign v3 exige o CPF mascarado (400 sem máscara).
    expect(a.documentation).toBe("123.456.789-09");
    expect(a.communicate_events).toEqual({
      signature_request: "whatsapp",
      document_signed: "whatsapp",
    });
  });
});

describe("requisitos", () => {
  it("assinar: action agree/sign relacionando documento e signatário", () => {
    const b = requisitoAssinarBody("doc_1", "sig_1") as {
      data: { attributes: Record<string, unknown>; relationships: Record<string, unknown> };
    };
    expect(b.data.attributes).toEqual({ action: "agree", role: "sign" });
    expect(b.data.relationships).toEqual({
      document: { data: { type: "documents", id: "doc_1" } },
      signer: { data: { type: "signers", id: "sig_1" } },
    });
  });

  it("autenticar: provide_evidence por e-mail", () => {
    const b = requisitoAutenticarBody("doc_1", "sig_1") as {
      data: { attributes: Record<string, unknown> };
    };
    expect(b.data.attributes).toEqual({
      action: "provide_evidence",
      auth: "email",
    });
  });
});

describe("ativarBody / notificacaoBody / webhookBody", () => {
  it("ativar põe o envelope em running", () => {
    const b = ativarBody("env_1") as {
      data: { id: string; type: string; attributes: { status: string } };
    };
    expect(b.data.id).toBe("env_1");
    expect(b.data.type).toBe("envelopes");
    expect(b.data.attributes.status).toBe("running");
  });

  it("notificação tem o tipo certo", () => {
    const b = notificacaoBody() as { data: { type: string } };
    expect(b.data.type).toBe("notifications");
  });

  it("webhook assina os eventos de fechamento e recusa", () => {
    const b = webhookBody("https://garbai.com.br/api/clicksign/webhook") as {
      data: { attributes: { endpoint: string; status: string; events: string[] } };
    };
    expect(b.data.attributes.endpoint).toBe(
      "https://garbai.com.br/api/clicksign/webhook"
    );
    expect(b.data.attributes.status).toBe("active");
    expect(b.data.attributes.events).toEqual([
      "document_closed",
      "auto_close",
      "refusal",
    ]);
  });
});

describe("verificarHmac", () => {
  const secret = "segredo-do-tenant";
  const body = '{"event":"document_closed"}';
  const assinatura = crypto.createHmac("sha256", secret).update(body).digest("hex");

  it("aceita a assinatura correta", () => {
    expect(verificarHmac(secret, body, assinatura)).toBe(true);
  });

  it("aceita com o prefixo sha256=", () => {
    expect(verificarHmac(secret, body, `sha256=${assinatura}`)).toBe(true);
  });

  it("rejeita assinatura adulterada", () => {
    expect(verificarHmac(secret, body, assinatura.replace(/.$/, "0"))).toBe(false);
  });

  it("rejeita corpo adulterado", () => {
    expect(verificarHmac(secret, body + " ", assinatura)).toBe(false);
  });

  it("rejeita quando falta segredo ou assinatura", () => {
    expect(verificarHmac("", body, assinatura)).toBe(false);
    expect(verificarHmac(secret, body, null)).toBe(false);
    expect(verificarHmac(secret, body, "")).toBe(false);
  });

  it("rejeita assinatura não-hex sem lançar", () => {
    expect(verificarHmac(secret, body, "não-é-hex")).toBe(false);
  });
});

describe("extração do webhook", () => {
  it("lê o aviso no formato da documentação (metadata do documento)", () => {
    const key = "0a1b2c3d-0000-4000-8000-000000000001";
    const aviso = {
      event: { name: "document_closed" },
      document: { key, status: "closed", metadata: { onboardingId: "onb_1" } },
    };
    expect(extrairOnboardingId(aviso)).toBe("onb_1");
    expect(extrairEventoWebhook(aviso)).toBe("document_closed");
    expect(extrairDocumentKey(aviso)).toBe(key);
    expect(extrairOnboardingId({ document: { key, metadata: {} } })).toBeNull();
    expect(extrairDocumentKey({ document: { key: "fulano@acme.com" } })).toBeNull();
  });

  it("acha o onboardingId na metadata (vários formatos)", () => {
    expect(extrairOnboardingId({ data: { metadata: { onboardingId: "onb_1" } } })).toBe("onb_1");
    expect(extrairOnboardingId({ metadata: { onboardingId: "onb_2" } })).toBe("onb_2");
    expect(
      extrairOnboardingId({ data: { attributes: { metadata: { onboardingId: "onb_3" } } } })
    ).toBe("onb_3");
    expect(extrairOnboardingId({})).toBeNull();
  });

  it("lê o nome do evento", () => {
    expect(extrairEventoWebhook({ event: { name: "document_closed" } })).toBe("document_closed");
    expect(extrairEventoWebhook({ event: "auto_close" })).toBe("auto_close");
    expect(extrairEventoWebhook({ type: "refusal" })).toBe("refusal");
    expect(extrairEventoWebhook({})).toBeNull();
  });
});

describe("normalizadores", () => {
  it("normalizarTelefone junta DDD + número só com dígitos", () => {
    expect(normalizarTelefone("44", "99999-0000")).toBe("44999990000");
  });
});
