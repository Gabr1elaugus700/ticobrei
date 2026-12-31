/**
 * Cliente da API Omie (chamado só no servidor — as credenciais nunca
 * chegam ao browser). Espelha as chamadas que o fluxo n8n usa.
 */
import type { FiltrosTitulos } from "@/lib/filtros";
import { dateInputParaOmie, digits } from "@/lib/format";

const OMIE_BASE = "https://app.omie.com.br/api/v1";

export type OmieCreds = { appKey: string; appSecret: string };

/** Erro de negócio devolvido pela Omie (faultstring). */
export class OmieError extends Error {
  constructor(
    public call: string,
    public faultstring: string,
    public faultcode?: string
  ) {
    super(`Omie ${call}: ${faultstring}`);
    this.name = "OmieError";
  }
}

type OmieFault = { faultstring?: string; faultcode?: string };

/**
 * Únicas operações que o portal pode fazer na Omie: consultas e o cadastro de
 * cliente e contrato. O faturamento é feito só pelo usuário, dentro da Omie
 * (RF-32): não incluir aqui FaturarLoteContrato, faturamento de OS nem NFS-e.
 */
const OPERACOES_PERMITIDAS = {
  ListarContasReceber: "financas/contareceber",
  ListarClientesResumido: "geral/clientes",
  ConsultarCliente: "geral/clientes",
  ObterBoleto: "financas/contareceberboleto",
  ObterPix: "financas/pix",
  UpsertCliente: "geral/clientes",
  IncluirContrato: "servicos/contrato",
} as const;

export type OperacaoOmie = keyof typeof OPERACOES_PERMITIDAS;

/** Exportada para o teste da trava; use as funções específicas abaixo. */
export async function omieCall<T>(
  call: OperacaoOmie,
  param: Record<string, unknown>,
  creds: OmieCreds
): Promise<T> {
  if (!Object.hasOwn(OPERACOES_PERMITIDAS, call)) {
    throw new OmieError(call, "operação não permitida pelo portal");
  }
  const res = await fetch(`${OMIE_BASE}/${OPERACOES_PERMITIDAS[call]}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      call,
      app_key: creds.appKey,
      app_secret: creds.appSecret,
      param: [param],
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => null)) as (T & OmieFault) | null;
  if (data && data.faultstring) {
    throw new OmieError(call, data.faultstring, data.faultcode);
  }
  if (!res.ok || !data) {
    throw new OmieError(call, `HTTP ${res.status}`);
  }
  return data as T;
}

// ---- Contas a receber -----------------------------------------------------

export type OmieTitulo = {
  codigo_lancamento_omie?: number;
  codigo_cliente_fornecedor?: number;
  codigo_tipo_documento?: string;
  valor_documento?: number;
  data_vencimento?: string;
  numero_documento?: string;
  numero_parcela?: string;
  status_titulo?: string;
};

type ListarContasReceberResp = {
  pagina?: number;
  total_de_paginas?: number;
  registros?: number;
  total_de_registros?: number;
  conta_receber_cadastro?: OmieTitulo[];
};

/**
 * Monta o `param` (sem a página) do ListarContasReceber a partir dos filtros.
 * Função pura — é o seam de teste do recorte.
 *
 * Situação -> filtrar_por_status (a grafia de SituacaoFiltro já é a da Omie).
 * Faturamento -> filtrar_por_registro_de/ate. **Faturamento é a data de
 * REGISTRO, não de emissão** (decisão da Orien): não trocar para
 * filtrar_por_emissao_*. Um limite de data nulo é omitido (a Omie aplica o
 * default dela para aquele lado).
 */
export function buildListarContasReceberParam(
  filtros: FiltrosTitulos
): Record<string, unknown> {
  const param: Record<string, unknown> = {
    registros_por_pagina: 100,
    apenas_importado_api: "N",
    filtrar_por_status: filtros.situacao,
  };

  const de = dateInputParaOmie(filtros.registroDe);
  const ate = dateInputParaOmie(filtros.registroAte);
  if (de) param.filtrar_por_registro_de = de;
  if (ate) param.filtrar_por_registro_ate = ate;

  return param;
}

/** Lista os títulos que batem com os filtros, paginando até o fim. */
export async function listarTitulos(
  creds: OmieCreds,
  filtros: FiltrosTitulos
): Promise<OmieTitulo[]> {
  const base = buildListarContasReceberParam(filtros);
  const out: OmieTitulo[] = [];
  let pagina = 1;
  let totalPaginas = 1;

  do {
    const resp = await omieCall<ListarContasReceberResp>(
      "ListarContasReceber",
      { ...base, pagina },
      creds
    );
    out.push(...(resp.conta_receber_cadastro ?? []));
    totalPaginas = resp.total_de_paginas ?? 1;
    pagina += 1;
  } while (pagina <= totalPaginas && pagina <= 200);

  return out;
}

// ---- Clientes (para resolver nomes) ---------------------------------------

type ClienteResumido = {
  codigo_cliente?: number;
  razao_social?: string;
  nome_fantasia?: string;
};

type ListarClientesResumidoResp = {
  total_de_paginas?: number;
  clientes_cadastro_resumido?: ClienteResumido[];
};

/**
 * Mapa codigo_cliente -> nome. Busca o resumo de clientes paginado uma vez.
 * Best-effort: se falhar, devolve mapa vazio (a lista ainda funciona por código).
 */
export async function mapaClientes(
  creds: OmieCreds
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  let pagina = 1;
  let totalPaginas = 1;

  do {
    const resp = await omieCall<ListarClientesResumidoResp>(
      "ListarClientesResumido",
      {
        pagina,
        registros_por_pagina: 100,
        apenas_importado_api: "N",
      },
      creds
    );
    for (const c of resp.clientes_cadastro_resumido ?? []) {
      if (c.codigo_cliente != null) {
        mapa.set(
          String(c.codigo_cliente),
          c.nome_fantasia?.trim() || c.razao_social?.trim() || ""
        );
      }
    }
    totalPaginas = resp.total_de_paginas ?? 1;
    pagina += 1;
  } while (pagina <= totalPaginas && pagina <= 200);

  return mapa;
}

// ---- Consulta de um cliente (telefone / contato) --------------------------

export type OmieCliente = {
  codigo_cliente_omie?: number;
  razao_social?: string;
  nome_fantasia?: string;
  contato?: string;
  telefone1_ddd?: string;
  telefone1_numero?: string;
};

export async function consultarCliente(
  codCliente: string,
  creds: OmieCreds
): Promise<OmieCliente> {
  return omieCall<OmieCliente>(
    "ConsultarCliente",
    { codigo_cliente_omie: Number(codCliente) },
    creds
  );
}

/** Monta o número no formato da Evolution: 55 + DDD + número (só dígitos). */
export function montarNumero(cliente: OmieCliente): string | null {
  const ddd = digits(cliente.telefone1_ddd);
  const num = digits(cliente.telefone1_numero);
  if (!ddd || !num) return null;
  return `55${ddd}${num}`;
}

export function nomeContato(cliente: OmieCliente): string {
  return (
    cliente.contato?.trim() ||
    cliente.nome_fantasia?.trim() ||
    cliente.razao_social?.trim() ||
    ""
  );
}

// ---- Boleto / PIX de um título --------------------------------------------

export type OmieBoleto = {
  cLinkBoleto?: string;
  cNumBoleto?: string;
  cCodBarras?: string;
  cGerado?: string; // "S" quando já gerado
  cCodStatus?: string;
  cMensalStatus?: string;
};

export async function obterBoleto(
  nCodTitulo: string,
  creds: OmieCreds
): Promise<OmieBoleto> {
  return omieCall<OmieBoleto>(
    "ObterBoleto",
    { nCodTitulo: Number(nCodTitulo) },
    creds
  );
}

export type OmiePix = {
  cUrlPix?: string;
  cEmv?: string;
  cStatus?: string;
};

export async function obterPix(
  nCodTitulo: string,
  creds: OmieCreds
): Promise<OmiePix> {
  return omieCall<OmiePix>(
    "ObterPix",
    { nCodTitulo: Number(nCodTitulo) },
    creds
  );
}

// ===========================================================================
// Onboarding: cadastro do cliente + contrato de serviço (spec §7).
// Disparado só APÓS a assinatura no ClickSign. Idempotente pela chave
// codigo_cliente_integracao = id do Onboarding.
// ===========================================================================

/**
 * Decodifica entidades HTML comuns (&amp;, &aacute; numéricas, etc.). A Omie
 * devolve e espera nomes com caracteres especiais escapados (RNF-4); usar ao
 * gravar/comparar razão social e endereços.
 */
export function decodeEntidadesHtml(s: string): string {
  return (s ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&"); // por último, p/ não decodificar em cascata
}

/** Soma `anos` a uma data "dd/mm/aaaa", devolvendo no mesmo formato. */
export function dataMaisAnos(dataDDMMAAAA: string, anos: number): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((dataDDMMAAAA ?? "").trim());
  if (!m) return dataDDMMAAAA;
  const [, dd, mm, yyyy] = m;
  return `${dd}/${mm}/${Number(yyyy) + anos}`;
}

// ---- UpsertCliente (RF-28) ------------------------------------------------

export type UpsertClienteInput = {
  onboardingId: string; // chave de idempotência (codigo_cliente_integracao)
  razao: string;
  cnpj: string; // só dígitos
  email: string;
  telefoneDdd: string;
  telefoneNumero: string;
  logradouro: string;
  numeroEnd: string;
  complemento?: string | null;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
};

/**
 * Monta o `param` do UpsertCliente — função pura (seam de teste).
 * `codigo_cliente_integracao` = id do Onboarding garante a idempotência.
 * 🔎 Confirmar no portal do dev: `cep`, `complemento`, `pessoa_fisica`.
 */
export function montarUpsertClienteParam(
  i: UpsertClienteInput
): Record<string, unknown> {
  return {
    codigo_cliente_integracao: i.onboardingId,
    razao_social: decodeEntidadesHtml(i.razao),
    cnpj_cpf: i.cnpj,
    email: i.email,
    telefone1_ddd: i.telefoneDdd,
    telefone1_numero: i.telefoneNumero,
    endereco: decodeEntidadesHtml(i.logradouro),
    endereco_numero: i.numeroEnd,
    complemento: i.complemento ? decodeEntidadesHtml(i.complemento) : "",
    bairro: decodeEntidadesHtml(i.bairro),
    cidade: `${decodeEntidadesHtml(i.cidade)} (${i.uf})`, // formato "Cidade (UF)"
    estado: i.uf,
    cep: i.cep,
    tags: { tag: "Cliente" },
  };
}

type UpsertClienteResp = {
  codigo_cliente_omie?: number;
  codigo_cliente_integracao?: string;
};

/** RF-28: cadastra/atualiza o cliente; devolve o codigo_cliente_omie. */
export async function upsertCliente(
  creds: OmieCreds,
  param: Record<string, unknown>
): Promise<string> {
  const r = await omieCall<UpsertClienteResp>(
    "UpsertCliente",
    param,
    creds
  );
  if (r.codigo_cliente_omie == null) {
    throw new OmieError("UpsertCliente", "resposta sem codigo_cliente_omie");
  }
  return String(r.codigo_cliente_omie);
}

// ---- IncluirContrato (RF-29) ----------------------------------------------

/** "Molde" do contrato de serviço, vindo da config do tenant (RF-2). */
export type MoldeContrato = {
  codServico: string | null;
  contaCorrente: string | null;
  categoria: string | null;
};

export type IncluirContratoInput = {
  onboardingId: string; // gera o cCodIntCtr (idempotência)
  codigoClienteOmie: string;
  numero: string; // cNumCtr
  honorarios: number;
  diaVencimento: number;
  dataAssinatura: string; // dd/mm/aaaa → dVigInicial
  molde: MoldeContrato;
};

/** Dia em que o contrato aparece em "Faturar Hoje" na Omie; igual para todos. */
const DIA_FATURAMENTO = 1;

/** cCodIntCtr aceita até 20 caracteres; o id (cuid) tem 25. O final é a parte única. */
const codigoIntegracaoContrato = (onboardingId: string) =>
  onboardingId.slice(-20);

/**
 * Monta o `param` do IncluirContrato — função pura (seam de teste).
 * Vigência: dVigInicial = data da assinatura; dVigFinal = +10 anos (Q-K).
 * O contrato já nasce ativo, mensal e com vencimento em dia fixo. Isso só o
 * deixa disponível para faturar: quem fatura é o usuário, na Omie.
 *
 * Campos conforme https://app.omie.com.br/api/v1/servicos/contrato/
 */
export function montarIncluirContratoParam(
  i: IncluirContratoInput
): Record<string, unknown> {
  return {
    cabecalho: {
      cCodIntCtr: codigoIntegracaoContrato(i.onboardingId),
      nCodCli: Number(i.codigoClienteOmie),
      cNumCtr: i.numero,
      cCodSit: "10", // ativo
      dVigInicial: i.dataAssinatura,
      dVigFinal: dataMaisAnos(i.dataAssinatura, 10),
      nDiaFat: DIA_FATURAMENTO,
      cTipoFat: "01", // mensal
    },
    infAdic: {
      ...(i.molde.categoria ? { cCodCateg: i.molde.categoria } : {}),
      ...(i.molde.contaCorrente
        ? { nCodCC: Number(i.molde.contaCorrente) }
        : {}),
    },
    vencTextos: {
      cTpVenc: "002", // dia fixo do mês
      nDiaFixo: i.diaVencimento,
    },
    itensContrato: [
      {
        itemCabecalho: {
          ...(i.molde.codServico
            ? { codServico: Number(i.molde.codServico) }
            : {}),
          quant: 1,
          valorUnit: i.honorarios,
        },
      },
    ],
  };
}

type IncluirContratoResp = { nCodCtr?: number; cCodIntCtr?: string };

/** RF-29: cria o contrato de serviço; devolve o nCodCtr. */
export async function incluirContrato(
  creds: OmieCreds,
  param: Record<string, unknown>
): Promise<string> {
  const r = await omieCall<IncluirContratoResp>(
    "IncluirContrato",
    param,
    creds
  );
  if (r.nCodCtr == null) {
    throw new OmieError("IncluirContrato", "resposta sem nCodCtr");
  }
  return String(r.nCodCtr);
}
