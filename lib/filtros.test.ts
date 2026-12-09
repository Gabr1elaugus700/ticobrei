import { describe, it, expect } from "vitest";
import { parseFiltros, filtrosParaQuery, filtrosPadrao } from "@/lib/filtros";

const HOJE = "2026-12-07";

describe("parseFiltros", () => {
  it("aplica os defaults quando a URL está vazia", () => {
    expect(parseFiltros({}, HOJE)).toEqual({
      situacao: "AVENCER",
      registroDe: HOJE,
      registroAte: HOJE,
    });
  });

  it("aceita cada situação válida", () => {
    expect(parseFiltros({ situacao: "ATRASADO" }, HOJE).situacao).toBe("ATRASADO");
    expect(parseFiltros({ situacao: "EMABERTO" }, HOJE).situacao).toBe("EMABERTO");
  });

  it("cai no default AVENCER para situação inválida ou vazia", () => {
    expect(parseFiltros({ situacao: "PAGO" }, HOJE).situacao).toBe("AVENCER");
    expect(parseFiltros({ situacao: "" }, HOJE).situacao).toBe("AVENCER");
  });

  it("mantém datas válidas vindas da URL", () => {
    const f = parseFiltros({ de: "2026-01-01", ate: "2026-01-31" }, HOJE);
    expect(f.registroDe).toBe("2026-01-01");
    expect(f.registroAte).toBe("2026-01-31");
  });

  it("omite (null) um limite presente porém vazio ou em formato inválido", () => {
    expect(parseFiltros({ de: "" }, HOJE).registroDe).toBeNull();
    expect(parseFiltros({ ate: "31/01/2026" }, HOJE).registroAte).toBeNull();
  });

  it("usa hoje quando a chave de data está AUSENTE da URL", () => {
    const f = parseFiltros({ situacao: "AVENCER" }, HOJE);
    expect(f.registroDe).toBe(HOJE);
    expect(f.registroAte).toBe(HOJE);
  });

  it("pega o primeiro valor quando o parâmetro vem repetido", () => {
    expect(
      parseFiltros({ situacao: ["EMABERTO", "AVENCER"] }, HOJE).situacao
    ).toBe("EMABERTO");
  });
});

describe("filtrosParaQuery", () => {
  it("serializa situação e datas", () => {
    const q = filtrosParaQuery({
      situacao: "ATRASADO",
      registroDe: "2026-01-01",
      registroAte: "2026-01-31",
    });
    expect(q).toBe("situacao=ATRASADO&de=2026-01-01&ate=2026-01-31");
  });

  it("faz round-trip de limites nulos (vazio na URL volta como null)", () => {
    const f = {
      situacao: "AVENCER" as const,
      registroDe: null,
      registroAte: null,
    };
    const q = filtrosParaQuery(f);
    expect(q).toBe("situacao=AVENCER&de=&ate=");
    const sp = Object.fromEntries(new URLSearchParams(q));
    expect(parseFiltros(sp, HOJE)).toEqual(f);
  });
});

describe("filtrosPadrao", () => {
  it("é A Vencer com hoje nos dois lados", () => {
    expect(filtrosPadrao(HOJE)).toEqual({
      situacao: "AVENCER",
      registroDe: HOJE,
      registroAte: HOJE,
    });
  });
});
