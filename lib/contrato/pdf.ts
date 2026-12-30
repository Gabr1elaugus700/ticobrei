/**
 * Renderização HTML→PDF do contrato (RF-15). O renderizador Chromium fica
 * atrás da interface `ContratoRenderer`, carregado por import dinâmico para
 * não exigir as deps pesadas (`puppeteer-core`, `@sparticuz/chromium`) no
 * typecheck/testes — elas só são necessárias em runtime no servidor.
 *
 * Em produção (VPS Linux) usamos o Chromium empacotado (`@sparticuz/chromium`);
 * em dev (Windows/Mac) usamos o Chrome/Edge já instalado na máquina, para que
 * dê para gerar e visualizar o PDF localmente.
 */

import { existsSync } from "node:fs";

/** Cabeçalho e rodapé repetidos em todas as páginas (templates do Chromium). */
export type OpcoesPdf = {
  cabecalho: string;
  rodape: string;
  margem: { top: string; bottom: string; left: string; right: string };
};

export interface ContratoRenderer {
  render(html: string, opcoes?: OpcoesPdf): Promise<Buffer>;
}

/**
 * Corpo comum dos renderizadores: importa o puppeteer-core (especificador em
 * variável `string` de propósito, para o TS não resolver o módulo em
 * compilação), sobe o navegador com as opções dadas e imprime o HTML em A4.
 */
async function renderComPuppeteer(
  html: string,
  launchOpts: Record<string, unknown>,
  opcoes?: OpcoesPdf
): Promise<Buffer> {
  const puppeteerMod: string = "puppeteer-core";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const puppeteer: any = (await import(puppeteerMod)).default;

  const browser = await puppeteer.launch(launchOpts);
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      ...(opcoes
        ? {
            displayHeaderFooter: true,
            headerTemplate: opcoes.cabecalho,
            footerTemplate: opcoes.rodape,
            margin: opcoes.margem,
          }
        : {}),
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

/**
 * Renderizador de produção: Chromium headless empacotado (@sparticuz/chromium).
 */
export const chromiumRenderer: ContratoRenderer = {
  async render(html: string, opcoes?: OpcoesPdf): Promise<Buffer> {
    const chromiumMod: string = "@sparticuz/chromium";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chromium: any = (await import(chromiumMod)).default;

    return renderComPuppeteer(html, {
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: true,
    }, opcoes);
  },
};

/**
 * Caminhos comuns do Chrome/Edge por SO (barras normais; o Node normaliza no
 * Windows), fallback quando nenhuma variável de ambiente aponta o executável.
 * Edge entra por último por também ser Chromium e vir por padrão no Windows.
 */
function caminhosChromeComuns(): string[] {
  const local = process.env.LOCALAPPDATA ?? "";
  if (process.platform === "win32") {
    return [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      local ? local + "/Google/Chrome/Application/chrome.exe" : "",
      "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].filter(Boolean);
  }
  if (process.platform === "darwin") {
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ];
  }
  return [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/usr/bin/microsoft-edge",
  ];
}

/**
 * Resolve o executável do navegador para o renderizador de dev: primeiro as
 * variáveis de ambiente (`PUPPETEER_EXECUTABLE_PATH`/`CHROME_PATH`), depois os
 * caminhos padrão do SO. Retorna `undefined` se não achar — nesse caso o
 * puppeteer tenta localizar o canal "chrome" sozinho.
 */
export function acharChromeLocal(): string | undefined {
  const porEnv =
    process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH;
  if (porEnv && existsSync(porEnv)) return porEnv;
  return caminhosChromeComuns().find((p) => existsSync(p));
}

/**
 * Renderizador de dev: usa o Chrome/Edge instalado na máquina via
 * puppeteer-core, sem o `@sparticuz/chromium` (binário Linux que não roda no
 * Windows/Mac).
 */
export const chromeLocalRenderer: ContratoRenderer = {
  async render(html: string, opcoes?: OpcoesPdf): Promise<Buffer> {
    const executablePath = acharChromeLocal();
    return renderComPuppeteer(html, {
      headless: true,
      ...(executablePath ? { executablePath } : { channel: "chrome" }),
    }, opcoes);
  },
};

/**
 * Escolhe o renderizador conforme o ambiente: produção → Chromium empacotado;
 * fora de produção → Chrome local.
 */
export function renderizadorPadrao(): ContratoRenderer {
  return process.env.NODE_ENV === "production"
    ? chromiumRenderer
    : chromeLocalRenderer;
}

/** Gera o PDF do contrato a partir do HTML (injetável nos testes). */
export async function gerarPdfContrato(
  html: string,
  renderer: ContratoRenderer = renderizadorPadrao(),
  opcoes?: OpcoesPdf
): Promise<Buffer> {
  return renderer.render(html, opcoes);
}
