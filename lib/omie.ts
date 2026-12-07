/**
 * Cliente da API Omie (chamado só no servidor — as credenciais nunca
 * chegam ao browser). Espelha as chamadas que o fluxo n8n usa.
 */
import type { FiltrosTitulos } from "@/lib/filtros";
import { dateInputParaOmie } from "@/lib/format";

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

async function omieCall<T>(
  endpoint: string,
  call: string,
  param: Record<string, unknown>,
  creds: OmieCreds
): Promise<T> {
  const res = await fetch(`${OMIE_BASE}/${endpoint}/`, {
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
      "financas/contareceber",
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
      "geral/clientes",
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
    "geral/clientes",
    "ConsultarCliente",
    { codigo_cliente_omie: Number(codCliente) },
    creds
  );
}

/** Monta o número no formato da Evolution: 55 + DDD + número (só dígitos). */
export function montarNumero(cliente: OmieCliente): string | null {
  const ddd = (cliente.telefone1_ddd ?? "").replace(/\D/g, "");
  const num = (cliente.telefone1_numero ?? "").replace(/\D/g, "");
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
    "financas/contareceberboleto",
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
    "financas/pix",
    "ObterPix",
    { nCodTitulo: Number(nCodTitulo) },
    creds
  );
}
