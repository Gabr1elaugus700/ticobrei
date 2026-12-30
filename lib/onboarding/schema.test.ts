import { describe, it, expect } from "vitest";
import {
  validarCpf,
  validarCnpj,
  validarTelefone,
  separarTelefone,
  parseHonorarios,
  onboardingSchema,
  normalizarOnboarding,
} from "@/lib/onboarding/schema";

describe("validarCpf", () => {
  it("aceita CPF válido (com e sem máscara)", () => {
    expect(validarCpf("12345678909")).toBe(true);
    expect(validarCpf("123.456.789-09")).toBe(true);
  });
  it("rejeita tamanho errado, repetidos e dígito inválido", () => {
    expect(validarCpf("123")).toBe(false);
    expect(validarCpf("11111111111")).toBe(false);
    expect(validarCpf("12345678900")).toBe(false);
  });
});

describe("validarCnpj", () => {
  it("aceita CNPJ válido (com e sem máscara)", () => {
    expect(validarCnpj("11222333000181")).toBe(true);
    expect(validarCnpj("11.222.333/0001-81")).toBe(true);
  });
  it("rejeita tamanho errado, repetidos e dígito inválido", () => {
    expect(validarCnpj("123")).toBe(false);
    expect(validarCnpj("11111111111111")).toBe(false);
    expect(validarCnpj("12345678000190")).toBe(false);
  });
});

describe("telefone", () => {
  it("valida 10 ou 11 dígitos", () => {
    expect(validarTelefone("4433334444")).toBe(true);
    expect(validarTelefone("44999990000")).toBe(true);
    expect(validarTelefone("(44) 99999-0000")).toBe(true);
    expect(validarTelefone("123")).toBe(false);
  });
  it("separa DDD + número", () => {
    expect(separarTelefone("(44) 99999-0000")).toEqual({
      ddd: "44",
      numero: "999990000",
    });
  });
});

describe("parseHonorarios", () => {
  it("lê formato pt-BR", () => {
    expect(parseHonorarios("R$ 1.234,56")).toBeCloseTo(1234.56);
    expect(parseHonorarios("280,50")).toBeCloseTo(280.5);
    expect(parseHonorarios("280")).toBe(280);
  });
});

const formOk = {
  razao: "Padaria Pães & Cia Ltda",
  cnpj: "11.222.333/0001-81",
  rep: "João da Silva",
  cpf: "123.456.789-09",
  nacionalidade: "brasileiro",
  profissao: "empresário",
  email: "joao@acme.com",
  telefone: "(44) 99999-0000",
  cep: "87010-000",
  logradouro: "Rua das Flores",
  numeroEnd: "123",
  complemento: "",
  bairro: "Centro",
  cidade: "Maringá",
  uf: "pr",
  numero: "2026/00001",
  honorarios: "R$ 280,00",
  diaVencimento: "20",
  local: "Maringá/PR",
  dataAssinatura: "07/12/2026",
};

describe("onboardingSchema", () => {
  it("aceita um formulário completo e válido", () => {
    expect(onboardingSchema.safeParse(formOk).success).toBe(true);
  });

  it("rejeita CNPJ, e-mail e dia inválidos", () => {
    expect(onboardingSchema.safeParse({ ...formOk, cnpj: "123" }).success).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...formOk, email: "nao-email" }).success
    ).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...formOk, diaVencimento: "40" }).success
    ).toBe(false);
  });

  it("exige nome e sobrenome do representante, sem números", () => {
    const erroRep = (rep: string) =>
      onboardingSchema.safeParse({ ...formOk, rep }).error?.flatten().fieldErrors.rep;
    for (const rep of ["", "Teste", "  Teste  ", "João S", "João 123", "João Silva 2"]) {
      expect(erroRep(rep), rep).toEqual([
        "Informe o nome e o sobrenome do representante, sem números.",
      ]);
    }
    for (const rep of ["João Silva", "Ana D'Ávila", "José A. Souza", "Sá Élis", "Ana Costa-Lima"]) {
      expect(erroRep(rep), rep).toBeUndefined();
    }
  });

  it("rejeita honorário zero/negativo", () => {
    expect(
      onboardingSchema.safeParse({ ...formOk, honorarios: "0" }).success
    ).toBe(false);
  });

  it("rejeita razão social começando com 'Cliente' (RF-28)", () => {
    expect(
      onboardingSchema.safeParse({ ...formOk, razao: "Cliente Especial Ltda" })
        .success
    ).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...formOk, razao: "cliente" }).success
    ).toBe(false);
    // Não é falso-positivo: "Clientela" não começa com a palavra "Cliente".
    expect(
      onboardingSchema.safeParse({ ...formOk, razao: "Clientela Ltda" }).success
    ).toBe(true);
  });

  it("rejeita data fora do formato dd/mm/aaaa", () => {
    expect(
      onboardingSchema.safeParse({ ...formOk, dataAssinatura: "7 de dezembro" })
        .success
    ).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...formOk, dataAssinatura: "2026-12-07" })
        .success
    ).toBe(false);
  });
});

describe("normalizarOnboarding", () => {
  it("limpa máscaras, separa telefone, parseia honorário e sobe UF", () => {
    const d = onboardingSchema.parse(formOk);
    const n = normalizarOnboarding(d);
    expect(n.cnpj).toBe("11222333000181");
    expect(n.cpf).toBe("12345678909");
    expect(n.cep).toBe("87010000");
    expect(n.telefoneDdd).toBe("44");
    expect(n.telefoneNumero).toBe("999990000");
    expect(n.honorarios).toBeCloseTo(280);
    expect(n.uf).toBe("PR");
    expect(n.complemento).toBeNull();
  });
});
