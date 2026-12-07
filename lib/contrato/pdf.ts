/**
 * Renderização HTML→PDF do contrato (RF-15). O renderizador Chromium fica
 * atrás da interface `ContratoRenderer`, carregado por import dinâmico para
 * não exigir as deps pesadas (`puppeteer-core`, `@sparticuz/chromium`) no
 * typecheck/testes — elas só são necessárias em runtime no servidor (VPS).
 */

export interface ContratoRenderer {
  render(html: string): Promise<Buffer>;
}

/**
 * Renderizador padrão: Chromium headless via puppeteer-core + @sparticuz/
 * chromium. Os especificadores ficam em variáveis `string` de propósito, para
 * que o TypeScript não tente resolver os módulos em tempo de compilação.
 */
export const chromiumRenderer: ContratoRenderer = {
  async render(html: string): Promise<Buffer> {
    const chromiumMod: string = "@sparticuz/chromium";
    const puppeteerMod: string = "puppeteer-core";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chromium: any = (await import(chromiumMod)).default;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const puppeteer: any = (await import(puppeteerMod)).default;

    const browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: true,
    });
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: "networkidle0" });
      const pdf = await page.pdf({ format: "A4", printBackground: true });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  },
};

/** Gera o PDF do contrato a partir do HTML (injetável nos testes). */
export async function gerarPdfContrato(
  html: string,
  renderer: ContratoRenderer = chromiumRenderer
): Promise<Buffer> {
  return renderer.render(html);
}
