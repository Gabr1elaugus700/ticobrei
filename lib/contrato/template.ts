import { valorPorExtenso } from "./extenso";

/**
 * Template HTML do contrato de prestação de serviços (modelo 2026), para
 * HTML→PDF (RF-15/16). Função **pura** — seam de teste do mapeamento de dados.
 *
 * ⚠️ O texto das cláusulas abaixo é uma reconstrução funcional (o .docx
 * original não está no repo). Revisar o texto jurídico com a Orien antes do
 * go-live; o que o TicoBrei garante é o **mapeamento dos dados** (RF-16).
 */

export type DadosContrato = {
  numero: string;
  razao: string;
  cnpj: string; // só dígitos
  logradouro: string;
  numeroEnd: string;
  complemento?: string | null;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string; // só dígitos
  rep: string;
  cpf: string; // só dígitos
  nacionalidade?: string | null;
  profissao?: string | null;
  honorarios: number;
  diaVencimento: number;
  local: string;
  data: string; // dd/mm/aaaa (como informado)
};

function esc(s: string): string {
  return (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function maskCnpj(d: string): string {
  const s = (d ?? "").replace(/\D/g, "").padStart(14, "0").slice(0, 14);
  return `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}/${s.slice(8, 12)}-${s.slice(12)}`;
}

export function maskCpf(d: string): string {
  const s = (d ?? "").replace(/\D/g, "").padStart(11, "0").slice(0, 11);
  return `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9)}`;
}

export function maskCep(d: string): string {
  const s = (d ?? "").replace(/\D/g, "").padStart(8, "0").slice(0, 8);
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export function reaisFmt(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Linha de endereço completa da empresa. */
export function enderecoCompleto(d: DadosContrato): string {
  const compl = d.complemento?.trim() ? `, ${d.complemento.trim()}` : "";
  return `${d.logradouro}, ${d.numeroEnd}${compl} — ${d.bairro}, ${d.cidade}/${d.uf}, CEP ${maskCep(d.cep)}`;
}

/** Monta o HTML completo do contrato (print-ready A4). */
export function montarHtmlContrato(d: DadosContrato): string {
  const honorarioFmt = `${reaisFmt(d.honorarios)} (${valorPorExtenso(d.honorarios)})`;
  const qualifRep = [d.nacionalidade?.trim(), d.profissao?.trim()]
    .filter(Boolean)
    .join(", ");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Contrato ${esc(d.numero)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", Georgia, serif; font-size: 11.5pt; color: #111; line-height: 1.5; }
  h1 { font-size: 14pt; text-align: center; margin: 0 0 4pt; }
  .sub { text-align: center; font-size: 10pt; color: #444; margin-bottom: 18pt; }
  h2 { font-size: 11.5pt; margin: 16pt 0 4pt; }
  p { margin: 0 0 8pt; text-align: justify; }
  .parte { margin-bottom: 10pt; }
  .assinaturas { margin-top: 48pt; display: flex; justify-content: space-between; gap: 32pt; }
  .assinatura { flex: 1; text-align: center; }
  .linha { border-top: 1px solid #111; margin-top: 40pt; padding-top: 4pt; font-size: 10pt; }
  .local-data { margin-top: 28pt; }
</style>
</head>
<body>
  <h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS CONTÁBEIS</h1>
  <div class="sub">Contrato nº ${esc(d.numero)}</div>

  <p class="parte"><strong>CONTRATANTE:</strong> ${esc(d.razao)}, inscrita no CNPJ sob o nº ${maskCnpj(d.cnpj)}, com sede em ${esc(enderecoCompleto(d))}, neste ato representada por ${esc(d.rep)}${qualifRep ? `, ${esc(qualifRep)}` : ""}, inscrito(a) no CPF sob o nº ${maskCpf(d.cpf)}.</p>

  <p class="parte"><strong>CONTRATADA:</strong> Orien Soluções Contábeis, na qualidade de prestadora dos serviços contábeis objeto deste instrumento.</p>

  <p>As partes acima qualificadas têm, entre si, justo e contratado o presente Contrato de Prestação de Serviços Contábeis, que se regerá pelas cláusulas e condições seguintes.</p>

  <h2>Cláusula 1ª — Do objeto</h2>
  <p>A CONTRATADA prestará à CONTRATANTE os serviços de escrituração contábil e fiscal, apuração de tributos, folha de pagamento e obrigações acessórias correlatas, na forma da legislação vigente.</p>

  <h2>Cláusula 7ª — Dos honorários</h2>
  <p>Pela prestação dos serviços, a CONTRATANTE pagará à CONTRATADA honorários mensais no valor de <strong>${honorarioFmt}</strong>, com vencimento no dia <strong>${d.diaVencimento}</strong> de cada mês, reajustados anualmente na forma da lei.</p>

  <p>Parágrafo único. Os honorários serão cobrados mediante boleto bancário ou PIX, conforme meio disponibilizado pela CONTRATADA.</p>

  <h2>Cláusula 8ª — Do 13º honorário</h2>
  <p>Ao final de cada exercício, será devido um honorário adicional equivalente a uma mensalidade (13º honorário), proporcional ao período de vigência quando o contrato iniciar no curso do exercício.</p>

  <p class="local-data">${esc(d.local)}, ${esc(d.data)}.</p>

  <div class="assinaturas">
    <div class="assinatura">
      <div class="linha">${esc(d.rep)}<br/>CONTRATANTE</div>
    </div>
    <div class="assinatura">
      <div class="linha">Orien Soluções Contábeis<br/>CONTRATADA</div>
    </div>
  </div>
</body>
</html>`;
}
