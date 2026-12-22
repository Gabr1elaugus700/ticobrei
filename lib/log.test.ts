import { describe, expect, it } from "vitest";
import { mascarar, resumirErro } from "@/lib/log";

describe("mascarar", () => {
  it.each([
    ["número 5544991234567 inválido", "número *** inválido"],
    ["cpf 123.456.789-09 recusado", "cpf *** recusado"],
    ["cnpj 12.345.678/0001-95 recusado", "cnpj *** recusado"],
    ["fone (44) 99123-4567 inválido", "fone *** inválido"],
    ["email ana.silva@exemplo.com.br inválido", "email *** inválido"],
    ["postgresql://user:senha@db:5432/x", "postgresql://***@db:5432/x"],
  ])("%s", (entrada, saida) => {
    expect(mascarar(entrada)).toBe(saida);
  });

  it("mantém o que ajuda no diagnóstico", () => {
    expect(mascarar("Evolution /message: HTTP 400")).toBe("Evolution /message: HTTP 400");
  });
});

describe("resumirErro", () => {
  it("descarta propriedades extras", () => {
    const e = Object.assign(new Error("falhou"), { code: "P2002", corpo: "segredo" });
    const r = resumirErro(e);
    expect(r).toMatchObject({ type: "Error", code: "P2002", message: "falhou" });
    expect(JSON.stringify(r)).not.toContain("segredo");
  });

  it("não repete os argumentos da consulta do Prisma", () => {
    const e = new Error('Invalid `create()`:\n{ corpo: "Cliente X" }\n\nUnique constraint failed');
    e.name = "PrismaClientKnownRequestError";
    const r = resumirErro(e);
    expect(r.message).toBe("Unique constraint failed");
    expect(JSON.stringify(r)).not.toContain("Cliente X");
  });

  it("aceita algo que não é Error", () => {
    expect(resumirErro("caiu")).toEqual({ message: "caiu" });
  });
});
