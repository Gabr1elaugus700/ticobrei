import { afterEach, describe, it, expect, vi } from "vitest";
import {
  decodeEntidadesHtml,
  dataMaisAnos,
  montarUpsertClienteParam,
  montarIncluirContratoParam,
  incluirContrato,
  omieCall,
  type OperacaoOmie,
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
  },
};

describe("montarIncluirContratoParam", () => {
  it("usa os campos documentados pela Omie", () => {
    expect(montarIncluirContratoParam(contrato)).toEqual({
      cabecalho: {
        cCodIntCtr: "onb_abc",
        nCodCli: 9001,
        cNumCtr: "2026/00001",
        cCodSit: "10",
        dVigInicial: "07/12/2026",
        dVigFinal: "07/12/2036",
        nDiaFat: 20,
        cTipoFat: "01",
      },
      infAdic: { cCodCateg: "1.01.01", nCodCC: 777 },
      vencTextos: { cTpVenc: "002", nDiaFixo: 20 },
      itensContrato: [
        { itemCabecalho: { codServico: 555, quant: 1, valorUnit: 280 } },
      ],
    });
  });

  it("limita o código de integração a 20 caracteres, sem perder a parte única", () => {
    const codigo = (onboardingId: string) =>
      (
        montarIncluirContratoParam({ ...contrato, onboardingId }) as {
          cabecalho: { cCodIntCtr: string };
        }
      ).cabecalho.cCodIntCtr;
    const a = codigo("cmabcdefg0001xyz1abcdefg1");
    expect(a).toHaveLength(20);
    expect(a).not.toBe(codigo("cmabcdefg0001xyz1abcdefg2"));
    expect(a).toBe(codigo("cmabcdefg0001xyz1abcdefg1"));
  });

  it("omite campos do molde ainda não preenchidos (pendência Orien)", () => {
    const p = montarIncluirContratoParam({
      ...contrato,
      molde: { codServico: null, contaCorrente: null, categoria: null },
    });
    expect(p.infAdic).toEqual({});
    expect(p.itensContrato).toEqual([
      { itemCabecalho: { quant: 1, valorUnit: 280 } },
    ]);
  });
});

describe("o portal só cadastra na Omie, nunca fatura (RF-32)", () => {
  const creds = { appKey: "k", appSecret: "s" };
  afterEach(() => vi.unstubAllGlobals());

  it.each(["FaturarLoteContrato", "FaturarOS", "AlterarContrato", "toString"])(
    "recusa %s antes de chamar a Omie",
    async (call) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      await expect(omieCall(call as OperacaoOmie, {}, creds)).rejects.toThrow(
        "operação não permitida"
      );
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("cadastra o contrato com uma única chamada, IncluirContrato", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: { body: string }) =>
        new Response(JSON.stringify({ nCodCtr: 42 }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const param = montarIncluirContratoParam(contrato);
    expect(await incluirContrato(creds, param)).toBe("42");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://app.omie.com.br/api/v1/servicos/contrato/");
    expect(JSON.parse(init.body).call).toBe("IncluirContrato");
  });
});
