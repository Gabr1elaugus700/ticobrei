import { maskCnpj } from "@/lib/contrato/template";
import type { OpcoesPdf } from "@/lib/contrato/pdf";
import { MASCARAS } from "@/lib/mascaras";
import type { DadosMigracao } from "./dados";
import { LOGO_ORIEN } from "./logo";

/**
 * Documentos da migração contábil (docs/specs/migracao-contabil.md): Termo de
 * Transferência e Notificação de Encerramento. O texto é o dos PDFs de
 * referência da Orien; só os dados mudam. Funções puras.
 */

export type DadosDocumentos = DadosMigracao & {
  razao: string;
  cnpj: string; // só dígitos
  local: string;
  data: string; // dd/mm/aaaa
};

const ORIEN = { razao: "ORIEN SOLUÇÕES CONTÁBEIS LTDA", cnpj: "40.720.181/0001-45" };

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "01/01/2027" → "1 de janeiro de 2027". */
export function dataPorExtenso(data: string): string {
  const [dia, mes, ano] = data.split("/").map(Number);
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Todos os valores já formatados e escapados para o HTML. */
function campos(d: DadosDocumentos) {
  return {
    anterior: esc(d.anterior),
    cnpjAnterior: maskCnpj(d.cnpjAnterior),
    razao: esc(d.razao),
    cnpj: maskCnpj(d.cnpj),
    localData: `${esc(d.local)}, ${dataPorExtenso(d.data)}`,
    fim: dataPorExtenso(d.fimAnterior),
    inicio: dataPorExtenso(d.inicio),
    primeiraComp: d.inicio.slice(3),
    ultimaComp: esc(d.ultimaComp),
    exercicio: esc(d.exercicio),
    periodo: esc(d.periodoBalancete),
    prazo: dataPorExtenso(d.prazo),
    contato: esc(d.contato),
    telefone: MASCARAS.telefone(d.telefone),
    email: esc(d.email),
  };
}

function pagina(titulo: string, corpo: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${titulo}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Liberation Sans", Arial, Helvetica, sans-serif; font-size: 12pt; line-height: 1.5; color: #1f2422; }
  h1 { margin: 0 0 14pt; font-size: 16pt; line-height: 1.5; text-align: center; text-transform: uppercase; color: #134033; }
  p { margin: 0 0 6pt; text-align: justify; overflow-wrap: anywhere; }
  ul { margin: 6pt 0; padding: 0; list-style: none; }
  li { position: relative; margin-bottom: 2.5pt; padding-left: 15pt; text-align: justify; }
  li::before { content: "•"; position: absolute; left: 0; }
  .junto { white-space: nowrap; }
  .centro { text-align: center; }
  .fecho { break-inside: avoid; }
  .assinatura { width: 290pt; margin: 62pt auto 4pt; border-top: 0.55pt solid #c7d6cc; }
  .nova-pagina { break-before: page; }
</style>
</head>
<body>
${corpo}
</body>
</html>`;
}

const assinatura = (razao: string, cnpj: string) => `<div class="assinatura"></div>
    <p class="centro">${razao}<br/>CNPJ: ${cnpj}</p>`;

export function montarHtmlTermo(dados: DadosDocumentos): string {
  const d = campos(dados);
  return pagina(
    "Termo de transferência entre escritórios de contabilidade",
    `  <h1>Termo de transferência entre escritórios de contabilidade</h1>
  <p>À</p>
  <p>${d.anterior}</p>
  <p>CNPJ: ${d.cnpjAnterior}</p>
  <p>Ref.: Substituição de Escritório Contábil – ${d.razao}</p>
  <p>CNPJ: ${d.cnpj}</p>
  <p>${d.localData}</p>
  <p>Prezados,</p>
  <p>Na qualidade de representante legal da empresa ${d.razao}, inscrita no CNPJ sob nº ${d.cnpj}, venho por meio desta comunicar formalmente a substituição do escritório contábil responsável pela empresa, sendo ${d.ultimaComp} a última competência atribuída ao escritório anterior, conforme o encerramento ajustado entre as partes.</p>
  <p>A Orien iniciará os trabalhos contábeis em ${d.inicio}, com primeira competência em ${d.primeiraComp}. A empresa passará a ser atendida pelo seguinte escritório contábil:</p>
  <p>${ORIEN.razao}</p>
  <p>CNPJ: ${ORIEN.cnpj}</p>
  <p>Solicitamos que, até ${d.prazo}, sejam entregues as informações e os documentos das áreas contábil, fiscal e de departamento pessoal necessários à continuidade das obrigações da empresa.</p>
  <p class="nova-pagina"><strong>Documentos solicitados (mínimos para transição):</strong></p>
  <ul>
    <li>Extrato da folha de pagamento</li>
    <li>Fichas de registro dos funcionários atuais</li>
    <li>Demonstrativo de faturamento</li>
    <li>Balanço ${d.exercicio}</li>
    <li>DRE ${d.exercicio}</li>
    <li>Balancete ${d.periodo}</li>
    <li>Regularização ou revogação dos acessos e procurações eletrônicas, sem compartilhar senhas ou chaves privadas</li>
    <li>Contrato social e alterações</li>
    <li>Alvará</li>
    <li>Regularização do acesso ao Empregador Web pelo responsável da empresa</li>
  </ul>
  <p>Solicitamos que os documentos sejam encaminhados preferencialmente em formato digital e organizados, para o e-mail:</p>
  <p>${d.email}</p>
  <p>Ressaltamos que a não entrega da documentação dentro do prazo poderá comprometer obrigações legais da empresa, motivo pelo qual solicitamos atenção e prioridade no encerramento e transição.</p>
  <p>Sem mais para o momento, agradecemos desde já pela colaboração e permanecemos à disposição para eventuais alinhamentos durante o período de transição.</p>
  <div class="fecho">
    <p>Atenciosamente,</p>
    ${assinatura(d.razao, d.cnpj)}
  </div>`
  );
}

export function montarHtmlNotificacao(dados: DadosDocumentos): string {
  const d = campos(dados);
  return pagina(
    "Notificação de encerramento dos serviços contábeis",
    `  <h1>Notificação de encerramento dos serviços contábeis</h1>
  <p><strong>Ao escritório ${d.anterior}</strong></p>
  <p>CNPJ: ${d.cnpjAnterior}</p>
  <p>Prezados Senhores,</p>
  <p>A empresa ${d.razao}, inscrita no CNPJ sob nº ${d.cnpj} e representada por seu administrador ou representante legal, comunica o encerramento integral dos serviços contratados com esse escritório em ${d.fim}, observadas as condições da contratação vigente.</p>
  <p>O encerramento abrange os serviços contratados nas áreas contábil, fiscal, tributária, societária e de pessoal, incluindo escriturações, apurações, folhas de pagamento, encargos, guias, demonstrações, declarações e obrigações acessórias, bem como a elaboração e a transmissão das declarações anuais de IRPF dos sócios abrangidas pelo contrato. A última competência sob responsabilidade do escritório anterior é ${d.ultimaComp}, conforme ajustado entre as partes.</p>
  <p>A decisão decorre de deliberação interna da empresa e não de falha na prestação dos serviços. Agradecemos pelo trabalho e pela dedicação da equipe durante a parceria.</p>
  <p>Contamos com a mesma atenção até o encerramento, abrangendo o fechamento do exercício de ${d.exercicio}, a elaboração do balanço patrimonial e o cumprimento das obrigações correspondentes, nos respectivos prazos, ainda que posteriores à data do término, conforme as responsabilidades previstas no contrato vigente e no distrato.</p>
  <p>A partir de ${d.inicio}, os serviços abrangidos pela nova contratação serão assumidos pela ${ORIEN.razao}, inclusive os serviços de IRPF dos sócios previstos na nova contratação.</p>
  <p>Para a transição, solicitamos a entrega dos documentos, arquivos digitais, saldos, históricos das declarações de IRPF e demais informações contábeis, fiscais e de departamento pessoal até ${d.prazo}. Pedimos que a entrega e o cronograma das obrigações anuais sejam alinhados com ${d.contato}, pelo telefone <span class="junto">${d.telefone}</span> ou pelo e-mail ${d.email}.</p>
  <div class="fecho">
    <p>Atenciosamente,</p>
    <p class="centro">${d.localData}.</p>
    ${assinatura(d.razao, d.cnpj)}
  </div>`
  );
}

// Cabeçalho e rodapé são documentos à parte no Chromium: exigem estilo próprio.
const MOLDURA =
  "width:100%;margin:0 52pt;font-family:'Liberation Sans',Arial,sans-serif;-webkit-print-color-adjust:exact;";
const NUMERACAO =
  '<div style="margin-top:10pt;text-align:right;font-size:7.5pt;color:#47574f"><span class="pageNumber"></span> / <span class="totalPages"></span></div>';

export const PDF_NOTIFICACAO: OpcoesPdf = {
  cabecalho: "<span></span>",
  rodape: `<div style="${MOLDURA}">${NUMERACAO}</div>`,
  margem: { top: "17.6mm", bottom: "19.8mm", left: "18.3mm", right: "18.3mm" },
};

export const PDF_TERMO: OpcoesPdf = {
  cabecalho: `<div style="${MOLDURA}padding:14pt 0 10pt;border-bottom:0.55pt solid #c7d6cc;display:flex;justify-content:space-between;align-items:center;font-size:9pt;color:#134033">
  <img src="${LOGO_ORIEN}" style="width:111pt;height:47pt" /><span>Contabilidade Consultiva &amp; Estratégica</span></div>`,
  rodape: `<div style="${MOLDURA}color:#47574f"><div style="border-top:0.55pt solid #c7d6cc;padding-top:7pt;display:flex;font-size:7.3pt;line-height:9pt">
  <div style="width:164pt;padding-right:16pt"><b>Unidade Maringá</b><br/>Av. Tuiuti, 2412 - Sala 03, Térreo - Jardim Pinheiros I, Maringá - PR, 87043-629</div>
  <div style="width:164pt;padding-right:6pt"><b>Unidade Umuarama</b><br/>Av. Anhanguera, n°2898 - Zona V Umuarama - PR, 87504-290</div>
  <div><b>44 3227-4555</b><br/>contato@oriencontabil.com.br<br/>oriencontabil.com.br</div></div>${NUMERACAO}</div>`,
  margem: { top: "36.7mm", bottom: "32.5mm", left: "18.3mm", right: "18.3mm" },
};
