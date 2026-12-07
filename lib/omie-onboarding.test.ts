import { describe, it, expect } from "vitest";
import {
  decodeEntidadesHtml,
  dataMaisAnos,
  montarUpsertClienteParam,
  montarIncluirContratoParam,
  type UpsertClienteInput,
  type IncluirContratoInput,
} from "@/lib/omie";

describe("decodeEntidadesHtml", () => {
  it("decodifica entidades nomeadas e numéricas", () => {
    expect(decodeEntidadesHtml("Pães &amp; Cia")).toBe("Pães & Cia");
    expect(decodeEntidadesHtml("A &lt; B &gt; C")).toBe("A < B > C");
    expect(decodeEntidadesHtml("Jo&#227;o")).toBe("João");
    expect(decodeEntidadesHtml("d&#39;Água")).toBe("d'Água");
  });

  it("não quebra com string vazia", () => {
    expect(decodeEntidadesHtml("")).toBe("");
  });
});

describe("dataMaisAnos", () => {
  it("soma anos preservando dia/mês", () => {
    expect(dataMaisAnos("07/12/2026", 10)).toBe("07/12/2036");
  });

  it("devolve a entrada se não for dd/mm/aaaa", () => {
    expect(dataMaisAnos("2026-12-07", 10)).toBe("2026-12-07");
  });
});

const cliente: UpsertClienteInput = {
  onboardingId: "onb_abc",
  razao: "Padaria Pães &amp; Cia Ltda",
  cnpj: "12345678000190",
  email: "contato@paes.com",
  telefoneDdd: "44",
  telefoneNumero: "999990000",
  logradouro: "Rua das Flores",
  numeroEnd: "123",
  complemento: "Sala 2",
  bairro: "Centro",
  cidade: "Maringá",
  uf: "PR",
  cep: "87010000",
};

describe("montarUpsertClienteParam", () => {
  it("usa o id do onboarding como chave de idempotência", () => {
    const p = montarUpsertClienteParam(cliente);
    expect(p.codigo_cliente_integracao).toBe("onb_abc");
  });

  it("decodifica a razão social e monta a cidade como 'Cidade (UF)'", () => {
    const p = montarUpsertClienteParam(cliente);
    expect(p.razao_social).toBe("Padaria Pães & Cia Ltda");
    expect(p.cidade).toBe("Maringá (PR)");
    expect(p.estado).toBe("PR");
  });

  it("espalha telefone em DDD + número e marca a tag Cliente", () => {
    const p = montarUpsertClienteParam(cliente);
    expect(p.telefone1_ddd).toBe("44");
    expect(p.telefone1_numero).toBe("999990000");
    expect(p.tags).toEqual({ tag: "Cliente" });
  });

  it("complemento vazio quando ausente", () => {
    const p = montarUpsertClienteParam({ ...cliente, complemento: null });
    expect(p.complemento).toBe("");
  });
});

const contrato: IncluirContratoInput = {
  onboardingId: "onb_abc",
  codigoClienteOmie: "9001",
  numero: "2026/00001",
  honorarios: 280,
  diaVencimento: 20,
  dataAssinatura: "07/12/2026",
  molde: {
    codServico: "555",
    contaCorrente: "777",
    categoria: "1.01.01",
    tipoVencimento: "30",
  },
};

describe("montarIncluirContratoParam", () => {
  it("monta o cabeçalho com vigência +10 anos e dia fixo de faturamento", () => {
    const p = montarIncluirContratoParam(contrato) as {
      cabecalho: Record<string, unknown>;
    };
    expect(p.cabecalho.cCodIntCtr).toBe("onb_abc");
    expect(p.cabecalho.nCodCli).toBe(9001);
    expect(p.cabecalho.cNumCtr).toBe("2026/00001");
    expect(p.cabecalho.dVigInicial).toBe("07/12/2026");
    expect(p.cabecalho.dVigFinal).toBe("07/12/2036");
    expect(p.cabecalho.nDiaFat).toBe(20);
  });

  it("leva o honorário como valor do item e o serviço do molde", () => {
    const p = montarIncluirContratoParam(contrato) as {
      itensContrato: { itemCabecalho: Record<string, unknown> }[];
    };
    const item = p.itensContrato[0].itemCabecalho;
    expect(item.valorUnitario).toBe(280);
    expect(item.nCodServico).toBe(555);
  });

  it("omite campos do molde ainda não preenchidos (pendência Orien)", () => {
    const p = montarIncluirContratoParam({
      ...contrato,
      molde: { codServico: null, contaCorrente: null, categoria: null, tipoVencimento: null },
    }) as {
      cabecalho: Record<string, unknown>;
      itensContrato: { itemCabecalho: Record<string, unknown> }[];
    };
    expect("nCodCC" in p.cabecalho).toBe(false);
    expect("cTipoVenc" in p.cabecalho).toBe(false);
    expect("nCodServico" in p.itensContrato[0].itemCabecalho).toBe(false);
  });
});
