import type { OmieTitulo } from "@/lib/omie";

export type GrupoTipo = "boleto" | "pix" | "outro";

export type TituloRow = {
  codLancamento: string;
  codCliente: string;
  clienteNome: string;
  tipoDoc: string;
  grupo: GrupoTipo;
  valor: number;
  vencimento: string; // dd/mm/aaaa (como a Omie retorna)
  numeroDocumento: string | null;
  status: string;
};

export function grupoTipo(tipoDoc: string): GrupoTipo {
  const t = tipoDoc.toUpperCase();
  if (t === "PIX") return "pix";
  if (t === "BOL" || t === "REC") return "boleto";
  return "outro";
}

export function normalizar(
  t: OmieTitulo,
  nomes: Map<string, string>
): TituloRow {
  const cod =
    t.codigo_cliente_fornecedor != null
      ? String(t.codigo_cliente_fornecedor)
      : "";
  const tipoDoc = (t.codigo_tipo_documento ?? "").toUpperCase();
  return {
    codLancamento:
      t.codigo_lancamento_omie != null ? String(t.codigo_lancamento_omie) : "",
    codCliente: cod,
    clienteNome: nomes.get(cod) ?? "",
    tipoDoc,
    grupo: grupoTipo(tipoDoc),
    valor: Number(t.valor_documento ?? 0),
    vencimento: t.data_vencimento ?? "",
    numeroDocumento: t.numero_documento ? String(t.numero_documento) : null,
    status: t.status_titulo ?? "",
  };
}
