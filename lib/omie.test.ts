import { describe, it, expect } from "vitest";
import { buildListarContasReceberParam } from "@/lib/omie";
import type { FiltrosTitulos } from "@/lib/filtros";

const base: FiltrosTitulos = {
  situacao: "AVENCER",
  registroDe: "2026-12-07",
  registroAte: "2026-12-07",
};

describe("buildListarContasReceberParam", () => {
  it("mapeia a situação para filtrar_por_status", () => {
    expect(
      buildListarContasReceberParam({ ...base, situacao: "AVENCER" })
        .filtrar_por_status
    ).toBe("AVENCER");
    expect(
      buildListarContasReceberParam({ ...base, situacao: "ATRASADO" })
        .filtrar_por_status
    ).toBe("ATRASADO");
    expect(
      buildListarContasReceberParam({ ...base, situacao: "EMABERTO" })
        .filtrar_por_status
    ).toBe("EMABERTO");
  });

  it("converte a data de faturamento para dd/mm/aaaa nos campos de REGISTRO", () => {
    const p = buildListarContasReceberParam({
      situacao: "AVENCER",
      registroDe: "2026-12-07",
      registroAte: "2026-12-31",
    });
    expect(p.filtrar_por_registro_de).toBe("07/12/2026");
    expect(p.filtrar_por_registro_ate).toBe("31/12/2026");
  });

  it("nunca usa filtro de emissão (faturamento = registro)", () => {
    const p = buildListarContasReceberParam(base);
    expect(p.filtrar_por_emissao_de).toBeUndefined();
    expect(p.filtrar_por_emissao_ate).toBeUndefined();
  });

  it("omite os limites de data nulos", () => {
    const p = buildListarContasReceberParam({
      situacao: "EMABERTO",
      registroDe: null,
      registroAte: null,
    });
    expect("filtrar_por_registro_de" in p).toBe(false);
    expect("filtrar_por_registro_ate" in p).toBe(false);
  });

  it("mantém os parâmetros fixos da consulta", () => {
    const p = buildListarContasReceberParam(base);
    expect(p.registros_por_pagina).toBe(100);
    expect(p.apenas_importado_api).toBe("N");
  });
});
