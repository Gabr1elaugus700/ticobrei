import { afterEach, describe, expect, it, vi } from "vitest";
import {
  acompanharConexao,
  iniciarConexao,
  lerConexao,
  lerFalha,
  lerStatus,
  normalizarNumero,
  temInstancia,
} from "@/lib/whatsapp";

const creds = { baseUrl: "https://evo.test/", instance: "orien", apiKey: "chave" };

/** Evolution simulada: `estado` é a memória; `registro`, o banco dela. */
function simular(estado: string, registro = estado) {
  const chamadas: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const u = new URL(url);
    chamadas.push(`${init.method} ${u.pathname}${u.search}`);
    const json = (b: unknown) => new Response(JSON.stringify(b));
    if (u.pathname.includes("connectionState")) return json({ instance: { state: estado } });
    if (u.pathname.includes("fetchInstances")) return json([{ connectionStatus: registro }]);
    if (u.pathname.includes("logout")) {
      estado = "close";
      return json({});
    }
    const number = u.searchParams.get("number");
    return json({ base64: "data:image/png;base64,x", pairingCode: number ? "ABCD1234" : null });
  });
  return chamadas;
}
afterEach(() => vi.unstubAllGlobals());

describe("normalizarNumero", () => {
  it.each([
    ["(44) 99123-4567", "5544991234567"],
    ["+55 44 99123-4567", "5544991234567"],
    ["55 99123-4567", "5555991234567"], // DDD 55
    ["4433334444", "554433334444"],
    ["991234567", null],
    ["1 202 555 0100 99", null],
    ["", null],
  ])("%s", (entrada, saida) => expect(normalizarNumero(entrada)).toBe(saida));
});

describe("respostas da Evolution", () => {
  it("lê o status", () => {
    expect(lerStatus({ instance: { state: "open" } })).toBe("conectado");
    expect(lerStatus({ instance: { state: "connecting" } })).toBe("conectando");
    expect(lerStatus({ instance: { state: "refused" } })).toBe("desconectado");
    expect(() => lerStatus({ instance: {} })).toThrow();
    expect(() => lerStatus(null)).toThrow();
  });

  it("lê a conexão", () => {
    expect(() => lerConexao({ error: true, message: "x" })).toThrow();
    expect(lerConexao({ instance: { state: "open" } })).toEqual({ tipo: "conectado" });
    expect(lerConexao({ count: 0 })).toEqual({ tipo: "aguardando", qr: null, codigo: null });
    expect(lerConexao({ base64: "javascript:1" })).toMatchObject({ qr: null });
  });

  it("distingue o motivo da falha", () => {
    const inexistente = '{"response":{"message":["The \\"orien\\" instance does not exist"]}}';
    expect(lerFalha(401, "")).toBe("chave");
    expect(lerFalha(404, inexistente)).toBe("instancia");
    expect(lerFalha(404, "404 page not found")).toBe("fora"); // proxy sem a Evolution
    expect(lerFalha(503, "")).toBe("fora");
    expect(lerFalha(400, "")).toBeNull();
  });

  it("trata a falta de resposta como fora do ar", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    await expect(iniciarConexao(creds)).rejects.toMatchObject({ motivo: "fora" });
  });

  it("reconhece escritório sem instância", () => {
    expect(temInstancia({ evolutionBaseUrl: "-", evolutionInstance: "-" })).toBe(false);
    expect(temInstancia({ evolutionBaseUrl: "https://a.b", evolutionInstance: "orien" })).toBe(true);
  });
});

describe("iniciarConexao", () => {
  it("não mexe em quem já está conectado", async () => {
    const chamadas = simular("open");
    expect(await iniciarConexao(creds, "5544991234567")).toEqual({ tipo: "conectado" });
    expect(chamadas).toEqual(["GET /instance/connectionState/orien"]);
  });

  it("encerra a tentativa por QR Code antes de pedir o código", async () => {
    const chamadas = simular("connecting");
    expect(await iniciarConexao(creds, "5544991234567")).toMatchObject({ codigo: "ABCD1234" });
    expect(chamadas).toContain("DELETE /instance/logout/orien");
    expect(chamadas.at(-1)).toBe("GET /instance/connect/orien?number=5544991234567");
  });

  it("não derruba uma sessão pareada que está reconectando", async () => {
    const chamadas = simular("connecting", "open");
    await iniciarConexao(creds, "5544991234567");
    expect(chamadas.some((c) => c.startsWith("DELETE") || c.includes("/connect/"))).toBe(false);
  });

  it("não encerra nada para mostrar o QR Code", async () => {
    const chamadas = simular("connecting");
    expect(await iniciarConexao(creds)).toMatchObject({ tipo: "aguardando", codigo: null });
    expect(chamadas.some((c) => c.startsWith("DELETE"))).toBe(false);
  });
});

it("acompanhar não inicia uma tentativa", async () => {
  const chamadas = simular("close");
  await acompanharConexao(creds);
  expect(chamadas).toEqual(["GET /instance/connectionState/orien"]);
});
