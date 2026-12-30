import type { Tone } from "@/lib/onboarding/status";

/** Estado do envio dos documentos da migração, separado do status do contrato (R4). */
export const ENVIO = {
  pendente: "pendente",
  enviando: "enviando",
  enviado: "enviado",
  erro: "erro",
  /** Interrompido: não dá para saber se o item chegou ao cliente (R7). */
  incerto: "incerto",
} as const;

const ROTULOS: Record<string, { label: string; tone: Tone }> = {
  [ENVIO.pendente]: { label: "Aguardando envio", tone: "neutral" },
  [ENVIO.enviando]: { label: "Enviando", tone: "info" },
  [ENVIO.enviado]: { label: "Enviado", tone: "ok" },
  [ENVIO.erro]: { label: "Erro no envio", tone: "err" },
  [ENVIO.incerto]: { label: "Não confirmado", tone: "warn" },
};

export function statusMigracao(status: string): { label: string; tone: Tone } {
  return ROTULOS[status] ?? { label: status, tone: "neutral" };
}

export function podeReenviar(status: string | null): boolean {
  return status === ENVIO.erro || status === ENVIO.incerto;
}

type Enviados = {
  migracaoMensagemEm: Date | null;
  migracaoTermoEm: Date | null;
  migracaoNotificacaoEm: Date | null;
};

const ITENS = [
  { campo: "migracaoMensagemEm", nome: "Mensagem" },
  { campo: "migracaoTermoEm", nome: "Termo de Transferência" },
  { campo: "migracaoNotificacaoEm", nome: "Notificação de Encerramento" },
] as const;

export type ItemMigracao = (typeof ITENS)[number];

/** O que ainda falta enviar, na ordem de envio (R2 e R5). */
export function itensPendentes(onb: Enviados): ItemMigracao[] {
  return ITENS.filter((i) => !onb[i.campo]);
}
