import type { EvolutionCreds } from "./creds";
import { digits } from "./format";

/**
 * Conexão do WhatsApp do escritório na Evolution 2.3.7 (docs/specs/conexao-whatsapp.md).
 * As respostas da Evolution nunca são repassadas: podem trazer a API Key.
 */

export type StatusWhatsapp = "conectado" | "conectando" | "desconectado";

export type Conexao =
  | { tipo: "conectado" }
  | { tipo: "aguardando"; qr: string | null; codigo: string | null };

/** Por que a Evolution não atendeu: chave recusada, instância inexistente ou fora do ar. */
export type MotivoFalha = "chave" | "instancia" | "fora";

export class FalhaEvolution extends Error {
  constructor(
    readonly motivo: MotivoFalha,
    mensagem: string,
    opcoes?: ErrorOptions
  ) {
    super(mensagem, opcoes);
    this.name = "FalhaEvolution";
  }
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});

/** Só dígitos com o 55 na frente, ou null se não for um número brasileiro. */
export function normalizarNumero(entrada: string): string | null {
  const n = digits(entrada);
  if (n.length === 10 || n.length === 11) return `55${n}`;
  if ((n.length === 12 || n.length === 13) && n.startsWith("55")) return n;
  return null;
}

/** Lê o `connectionState`. Lança se a instância não estiver carregada na Evolution. */
export function lerStatus(json: unknown): StatusWhatsapp {
  const state = obj(obj(json).instance).state;
  if (typeof state !== "string") throw new Error("Evolution não informou o status da instância.");
  if (state === "open") return "conectado";
  return state === "connecting" ? "conectando" : "desconectado";
}

/** Lê o `connect`, que devolve erro com HTTP 200 e o status quando já está conectado. */
export function lerConexao(json: unknown): Conexao {
  const o = obj(json);
  if (o.error) throw new Error("Evolution recusou a conexão da instância.");
  if (obj(o.instance).state === "open") return { tipo: "conectado" };
  const { base64, pairingCode } = o;
  return {
    tipo: "aguardando",
    qr: typeof base64 === "string" && base64.startsWith("data:image/") ? base64 : null,
    codigo: typeof pairingCode === "string" && pairingCode ? pairingCode : null,
  };
}

/** Um 404 sem a mensagem da Evolution vem do proxy, quando ela está fora do ar. */
export function lerFalha(status: number, corpo: string): MotivoFalha | null {
  if (status === 401) return "chave";
  if (status === 404) return /instance does not exist/i.test(corpo) ? "instancia" : "fora";
  return status >= 500 ? "fora" : null;
}

/** O escritório da plataforma é criado com "-" nas credenciais. */
export function temInstancia(t: { evolutionBaseUrl: string; evolutionInstance: string }): boolean {
  return /^https?:\/\//.test(t.evolutionBaseUrl) && !["", "-"].includes(t.evolutionInstance.trim());
}

async function chamar(
  creds: EvolutionCreds,
  metodo: "GET" | "DELETE",
  rota: string,
  query: Record<string, string> = {},
  aceitar: number[] = []
): Promise<unknown> {
  const base = creds.baseUrl.replace(/\/+$/, "");
  const qs = new URLSearchParams(query).toString();
  const acao = `Evolution instance/${rota.split("/")[0]}`;
  const res = await fetch(`${base}/instance/${rota}${qs ? `?${qs}` : ""}`, {
    method: metodo,
    headers: { apikey: creds.apiKey },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch((e) => {
    throw new FalhaEvolution("fora", `${acao}: sem resposta`, { cause: e });
  });
  if (!res.ok && !aceitar.includes(res.status)) {
    const motivo = lerFalha(res.status, await res.text().catch(() => ""));
    const mensagem = `${acao}: HTTP ${res.status}`;
    throw motivo ? new FalhaEvolution(motivo, mensagem) : new Error(mensagem);
  }
  return res.json().catch(() => null);
}

const nome = (creds: EvolutionCreds) => encodeURIComponent(creds.instance);

export async function consultarStatus(creds: EvolutionCreds): Promise<StatusWhatsapp> {
  return lerStatus(await chamar(creds, "GET", `connectionState/${nome(creds)}`));
}

async function conectar(creds: EvolutionCreds, numero?: string): Promise<Conexao> {
  return lerConexao(
    await chamar(creds, "GET", `connect/${nome(creds)}`, numero ? { number: numero } : {})
  );
}

/**
 * Encerra uma tentativa em andamento. `connecting` também aparece quando uma
 * sessão já pareada está só reconectando, e o logout a apagaria: nesse caso o
 * registro da instância continua `open`, e nada é encerrado.
 */
async function encerrarTentativa(creds: EvolutionCreds): Promise<boolean> {
  const lista = await chamar(creds, "GET", "fetchInstances", { instanceName: creds.instance });
  const registro = obj(Array.isArray(lista) ? lista[0] : null).connectionStatus;
  if (registro !== "connecting" && registro !== "close") return false;

  // 400: já estava desconectada.
  await chamar(creds, "DELETE", `logout/${nome(creds)}`, {}, [400]);
  for (let i = 0; i < 16; i++) {
    if ((await consultarStatus(creds)) === "desconectado") return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Evolution não encerrou a tentativa de conexão anterior.");
}

/** Inicia a conexão por QR Code ou, com `numero`, por código de pareamento. */
export async function iniciarConexao(creds: EvolutionCreds, numero?: string): Promise<Conexao> {
  const status = await consultarStatus(creds);
  if (status === "conectado") return { tipo: "conectado" };
  // Com uma tentativa em andamento, a Evolution ignora o número.
  if (numero && status === "conectando" && !(await encerrarTentativa(creds))) {
    return { tipo: "aguardando", qr: null, codigo: null };
  }
  return conectar(creds, numero);
}

/** Acompanha a tentativa atual. Nunca inicia outra: `connect` só é chamado em andamento. */
export async function acompanharConexao(creds: EvolutionCreds): Promise<Conexao> {
  const status = await consultarStatus(creds);
  if (status === "conectado") return { tipo: "conectado" };
  if (status === "desconectado") return { tipo: "aguardando", qr: null, codigo: null };
  return conectar(creds);
}
