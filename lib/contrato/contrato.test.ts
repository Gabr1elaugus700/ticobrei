import { describe, it, expect } from "vitest";
import { valorPorExtenso, inteiroPorExtenso } from "@/lib/contrato/extenso";
import { formatNumeroContrato } from "@/lib/contrato/numero";
import {
  montarHtmlContrato,
  maskCnpj,
  maskCpf,
  maskCep,
  enderecoCompleto,
  type DadosContrato,
} from "@/lib/contrato/template";

describe("inteiroPorExtenso", () => {
  it.each([
    [0, "zero"],
    [1, "um"],
    [15, "quinze"],
    [100, "cem"],
    [101, "cento e um"],
    [250, "duzentos e cinquenta"],
    [1000, "mil"],
    [1200, "mil e duzentos"],
    [1250, "mil duzentos e cinquenta"],
    [2300, "dois mil e trezentos"],
    [1_000_000, "um milhão"],
  ])("%i → %s", (n, esperado) => {
    expect(inteiroPorExtenso(n as number)).toBe(esperado);
  });
});

describe("valorPorExtenso", () => {
  it("reais inteiros", () => {
    expect(valorPorExtenso(280)).toBe("duzentos e oitenta reais");
    expect(valorPorExtenso(1)).toBe("um real");
  });

  it("reais + centavos", () => {
    expect(valorPorExtenso(280.5)).toBe(
      "duzentos e oitenta reais e cinquenta centavos"
    );
    expect(valorPorExtenso(1.01)).toBe("um real e um centavo");
  });

  it("só centavos", () => {
    expect(valorPorExtenso(0.99)).toBe("noventa e nove centavos");
  });
});

describe("máscaras", () => {
  it("CNPJ / CPF / CEP", () => {
    expect(maskCnpj("12345678000190")).toBe("12.345.678/0001-90");
    expect(maskCpf("12345678909")).toBe("123.456.789-09");
    expect(maskCep("87010000")).toBe("87010-000");
  });
});

const dados: DadosContrato = {
  numero: "2026/00001",
  razao: "Padaria Pães & Cia Ltda",
  cnpj: "12345678000190",
  logradouro: "Rua das Flores",
  numeroEnd: "123",
  complemento: "Sala 2",
  bairro: "Centro",
  cidade: "Maringá",
  uf: "PR",
  cep: "87010000",
  rep: "João da Silva",
  cpf: "12345678909",
  nacionalidade: "brasileiro",
  profissao: "empresário",
  honorarios: 280,
  diaVencimento: 20,
  local: "Maringá/PR",
  data: "07/12/2026",
};

describe("enderecoCompleto", () => {
  it("monta logradouro, número, complemento, bairro, cidade/UF e CEP", () => {
    expect(enderecoCompleto(dados)).toBe(
      "Rua das Flores, 123, Sala 2 — Centro, Maringá/PR, CEP 87010-000"
    );
  });
});

describe("montarHtmlContrato", () => {
  const html = montarHtmlContrato(dados);

  it("inclui o número, a razão e o CNPJ/CPF mascarados", () => {
    expect(html).toContain("2026/00001");
    expect(html).toContain("Padaria Pães &amp; Cia Ltda"); // escapado no HTML
    expect(html).toContain("12.345.678/0001-90");
    expect(html).toContain("123.456.789-09");
  });

  it("inclui o honorário formatado + por extenso e o dia de vencimento", () => {
    expect(html).toMatch(/R\$\s?280,00/);
    expect(html).toContain("duzentos e oitenta reais");
    expect(html).toContain("dia <strong>20</strong>");
  });

  it("inclui representante, local e data", () => {
    expect(html).toContain("João da Silva");
    expect(html).toContain("Maringá/PR, 07/12/2026");
  });
});

describe("formatNumeroContrato", () => {
  it("formata AAAA/NNNNN com 5 dígitos", () => {
    expect(formatNumeroContrato(2026, 1)).toBe("2026/00001");
    expect(formatNumeroContrato(2026, 42)).toBe("2026/00042");
  });
});
