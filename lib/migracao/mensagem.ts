/** Mensagem que acompanha os documentos da migração (R14 a R16). Puro. */

export const VARIAVEIS_MIGRACAO = [
  "{representante}",
  "{razao}",
  "{anterior}",
  "{contato}",
  "{telefone}",
] as const;

export type ValoresMensagem = {
  representante: string;
  razao: string;
  anterior: string;
  contato: string;
  telefone: string;
};

export const MENSAGEM_MIGRACAO_PADRAO =
  "Olá, {representante}! Seguem os dois documentos da migração contábil da {razao}: " +
  "o Termo de Transferência e a Notificação de Encerramento. Por favor, assine os dois " +
  "e encaminhe ao escritório {anterior}. Qualquer dúvida, fale com {contato} pelo {telefone}.";

/** Variáveis do texto que o portal não sabe preencher. */
export function variaveisDesconhecidas(texto: string): string[] {
  const conhecidas: readonly string[] = VARIAVEIS_MIGRACAO;
  return [...new Set(texto.match(/\{[^{}]*\}/g) ?? [])].filter((v) => !conhecidas.includes(v));
}

/** Preenche as variáveis numa única passada; valor vazio mantém a variável visível. */
export function montarMensagem(texto: string, valores: ValoresMensagem): string {
  return texto.replace(
    /\{(representante|razao|anterior|contato|telefone)\}/g,
    (variavel, nome: keyof ValoresMensagem) => valores[nome] || variavel
  );
}
