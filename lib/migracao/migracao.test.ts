import { describe, it, expect } from "vitest";
import { somarDiasUteis } from "@/lib/diasUteis";
import { MASCARAS } from "@/lib/mascaras";
import { validarData } from "@/lib/validacao";
import { errosDoFormulario } from "@/lib/onboarding/schema";
import {
  migracaoSchema,
  normalizarMigracao,
  prazoAntesDoFim,
  prazoSugerido,
  sugerirPorFim,
  temMigracao,
} from "./dados";
import { MENSAGEM_MIGRACAO_PADRAO, montarMensagem, variaveisDesconhecidas } from "./mensagem";
import { dataPorExtenso, montarHtmlNotificacao, montarHtmlTermo } from "./documentos";
import { itensPendentes, podeReenviar } from "./status";

const form = {
  anterior: "ESCRITÓRIO MODELO CONTABILIDADE",
  cnpjAnterior: "11.222.333/0001-81",
  fimAnterior: "31/12/2026",
  inicio: "01/01/2027",
  ultimaComp: "12/2026",
  exercicio: "2026",
  periodoBalancete: "01/2026 a 12/2026",
  prazo: "31/12/2026",
  contato: "Adilson Oliveira - Contador",
  telefone: "(44) 3227-4555",
  email: "adilson@oriencontabil.com.br",
  mensagem: MENSAGEM_MIGRACAO_PADRAO,
};

const doc = {
  ...normalizarMigracao(migracaoSchema.parse(form)),
  razao: "EMPRESA EXEMPLO LTDA",
  cnpj: "11444777000161",
  local: "MARINGÁ/PR",
  data: "10/12/2026",
};

const erros = (m: Record<string, string>) => errosDoFormulario({ migracao: { ...form, ...m } });

describe("prazo de entrega", () => {
  it("soma 10 dias úteis a partir do dia seguinte", () => {
    expect(prazoSugerido("2026-12-29")).toBe("13/01/2027"); // pula 01/01
    expect(prazoSugerido("2026-12-10")).toBe("24/12/2026");
  });
  it("conta a partir de segunda quando preenchido no fim de semana", () => {
    expect(somarDiasUteis("2026-12-12", 1)).toBe("2026-12-14");
  });
  it("pula Carnaval, Sexta-feira Santa e Corpus Christi", () => {
    expect(somarDiasUteis("2027-02-05", 1)).toBe("2027-02-10"); // Carnaval 08 e 09/02
    expect(somarDiasUteis("2027-03-25", 1)).toBe("2027-03-29"); // Sexta-feira Santa 26/03
    expect(somarDiasUteis("2027-05-26", 1)).toBe("2027-05-28"); // Corpus Christi 27/05
  });
  it("avisa só quando o prazo cai antes do fim do anterior", () => {
    expect(prazoAntesDoFim("24/12/2026", "31/12/2026")).toBe(true);
    expect(prazoAntesDoFim("13/01/2027", "31/12/2026")).toBe(false);
    expect(prazoAntesDoFim("", "31/12/2026")).toBe(false);
  });
});

describe("sugestões", () => {
  it("deriva os campos do fim do anterior", () => {
    expect(sugerirPorFim("31/12/2026")).toEqual({
      inicio: "01/01/2027",
      ultimaComp: "12/2026",
      exercicio: "2026",
      periodoBalancete: "01/2026 a 12/2026",
    });
    expect(sugerirPorFim("30/06/2026")).toMatchObject({
      inicio: "01/07/2026",
      periodoBalancete: "01/2026 a 06/2026",
    });
  });
  it("não sugere nada com data inválida", () => {
    expect(sugerirPorFim("31/02/2026")).toEqual({});
  });
});

describe("validação", () => {
  it("aceita o formulário completo", () => {
    expect(migracaoSchema.safeParse(form).success).toBe(true);
  });
  it.each([
    ["anterior", " "],
    ["cnpjAnterior", "11.222.333/0001-82"],
    ["fimAnterior", "31/02/2026"],
    ["inicio", "31/12/2026"], // igual ao fim
    ["ultimaComp", "13/2026"],
    ["exercicio", "26"],
    ["periodoBalancete", "12/2026 a 01/2026"],
    ["prazo", ""],
    ["contato", ""],
    ["telefone", "3227"],
    ["email", "adilson"],
    ["mensagem", ""],
    ["mensagem", "Olá, {nome}"],
  ])("recusa %s = %j no próprio campo", (campo, valor) => {
    const e = erros({ [campo]: valor });
    expect(e[`migracao.${campo}`]).toBeTruthy();
    expect(Object.keys(e).filter((k) => k.startsWith("migracao."))).toHaveLength(1);
  });
  it("só exige os campos quando a opção está marcada", () => {
    const e = errosDoFormulario({});
    expect(Object.keys(e).some((k) => k.startsWith("migracao"))).toBe(false);
  });
  it("recusa datas que não existem", () => {
    expect(validarData("29/02/2028")).toBe(true);
    expect(validarData("29/02/2027")).toBe(false);
  });
  it("vale só para a Orien", () => {
    expect(temMigracao({ slug: "orien" })).toBe(true);
    expect(temMigracao({ slug: "outro" })).toBe(false);
  });
});

describe("mensagem", () => {
  const valores = {
    representante: "Maria",
    razao: "ACME {anterior}",
    anterior: "MODELO",
    contato: "Adilson",
    telefone: "(44) 3227-4555",
  };
  it("preenche as variáveis sem reprocessar os valores", () => {
    expect(montarMensagem("{representante} / {razao} / {anterior}", valores)).toBe(
      "Maria / ACME {anterior} / MODELO"
    );
    expect(montarMensagem(MENSAGEM_MIGRACAO_PADRAO, { ...valores, razao: "ACME" })).not.toMatch(/[{}]/);
  });
  it("aponta variáveis desconhecidas", () => {
    expect(variaveisDesconhecidas("{razao} {valor} {valor}")).toEqual(["{valor}"]);
  });
});

describe("documentos", () => {
  it("escreve datas por extenso", () => {
    expect(dataPorExtenso("01/03/2027")).toBe("1 de março de 2027");
  });
  it("preenche o Termo", () => {
    const html = montarHtmlTermo(doc);
    for (const t of [
      "ESCRITÓRIO MODELO CONTABILIDADE",
      "CNPJ: 11.222.333/0001-81",
      "MARINGÁ/PR, 10 de dezembro de 2026",
      "em 1 de janeiro de 2027, com primeira competência em 01/2027",
      "até 31 de dezembro de 2026",
      "Balancete 01/2026 a 12/2026",
    ]) expect(html).toContain(t);
    expect(html).not.toMatch(/undefined|NaN/);
  });
  it("preenche a Notificação", () => {
    const html = montarHtmlNotificacao({ ...doc, prazo: "13/01/2027" });
    expect(html).toContain("esse escritório em 31 de dezembro de 2026");
    expect(html).toContain("pessoal até 13 de janeiro de 2027");
    expect(html).toContain(">(44) 3227-4555<");
    expect(html).not.toMatch(/undefined|NaN/);
  });
  it("escapa os textos do formulário", () => {
    const html = montarHtmlTermo({ ...doc, razao: "A & B <script>" });
    expect(html).toContain("A &amp; B &lt;script&gt;");
    expect(html).not.toContain("<script>");
  });
});

describe("envio", () => {
  const nada = { migracaoMensagemEm: null, migracaoTermoEm: null, migracaoNotificacaoEm: null };
  it("envia mensagem, Termo e Notificação, nessa ordem", () => {
    expect(itensPendentes(nada).map((i) => i.campo)).toEqual([
      "migracaoMensagemEm",
      "migracaoTermoEm",
      "migracaoNotificacaoEm",
    ]);
  });
  it("retoma só o que faltou", () => {
    const parcial = { ...nada, migracaoMensagemEm: new Date(), migracaoTermoEm: new Date() };
    expect(itensPendentes(parcial).map((i) => i.nome)).toEqual(["Notificação de Encerramento"]);
  });
  it("só reenvia após erro ou envio não confirmado", () => {
    expect(podeReenviar("erro")).toBe(true);
    expect(podeReenviar("incerto")).toBe(true);
    expect(podeReenviar("enviado")).toBe(false);
    expect(podeReenviar(null)).toBe(false);
  });
});

describe("máscaras", () => {
  it("formata valores parciais e completos", () => {
    expect(MASCARAS.cnpj("112223")).toBe("11.222.3");
    expect(MASCARAS.telefone("4432274555")).toBe("(44) 3227-4555");
    expect(MASCARAS.telefone("44999990000")).toBe("(44) 99999-0000");
    expect(MASCARAS.periodo("012026122026")).toBe("01/2026 a 12/2026");
    expect(MASCARAS.uf("pr1")).toBe("PR");
  });
});
