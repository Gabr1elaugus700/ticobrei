"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  acompanharWhatsapp,
  conectarPorCodigo,
  conectarPorQrCode,
  type ResultadoConexao,
} from "@/app/actions/whatsapp";

type Status = "conectado" | "conectando" | "desconectado" | "indisponivel";

const STATUS: Record<Status, { label: string; ponto: string }> = {
  conectado: { label: "WhatsApp conectado", ponto: "bg-received" },
  conectando: { label: "Conectando", ponto: "bg-soon" },
  desconectado: { label: "WhatsApp desconectado", ponto: "bg-overdue" },
  indisponivel: { label: "WhatsApp indisponível", ponto: "bg-muted" },
};

const INTERVALO_STATUS = 30_000;
const INTERVALO_CONEXAO = 3_000;
const LIMITE_CONEXAO = 180_000;

const botao =
  "rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-60";

function IconeWhatsapp() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1l-4.7 1.4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 8.5c0 3.6 2.9 6.5 6.5 6.5l.9-1.7-2-1.1-1 .8a5 5 0 0 1-2.4-2.4l.8-1-1.1-2L9 8.5Z" fill="currentColor" />
    </svg>
  );
}

/** Status da instância do escritório, no cabeçalho. Abre o modal de conexão. */
export function WhatsappStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [aberto, setAberto] = useState(false);

  const consultar = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp", { cache: "no-store" });
      setStatus(res.ok ? (await res.json()).status : "indisponivel");
    } catch {
      setStatus("indisponivel");
    }
  }, []);

  useEffect(() => {
    const seVisivel = () => {
      if (document.visibilityState === "visible") void consultar();
    };
    seVisivel();
    const id = setInterval(seVisivel, INTERVALO_STATUS);
    document.addEventListener("visibilitychange", seVisivel);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", seVisivel);
    };
  }, [consultar]);

  if (!status) return null;
  const st = STATUS[status];

  return (
    <>
      <button
        type="button"
        onClick={() => (status === "indisponivel" ? void consultar() : setAberto(true))}
        title={status === "indisponivel" ? `${st.label}. Clique para tentar de novo.` : st.label}
        aria-label={st.label}
        className="flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 text-[13px] font-medium text-ink transition hover:bg-canvas"
      >
        <span className="text-muted">
          <IconeWhatsapp />
        </span>
        <span className="hidden lg:inline">{st.label}</span>
        <span className={`h-2 w-2 rounded-full ${st.ponto}`} />
      </button>
      {aberto && (
        <ModalConexao
          jaConectado={status === "conectado"}
          aoConectar={() => setStatus("conectado")}
          aoFechar={() => {
            setAberto(false);
            void consultar();
          }}
        />
      )}
    </>
  );
}

function ModalConexao({
  jaConectado,
  aoConectar,
  aoFechar,
}: {
  jaConectado: boolean;
  aoConectar: () => void;
  aoFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  // Cada tentativa tem um número; mudar o número encerra o acompanhamento anterior.
  const tentativa = useRef(0);
  // A Evolution pode devolver o código da tentativa anterior até gerar o novo.
  const codigoAntigo = useRef<string | null>(null);
  const avisarConexao = useRef(aoConectar);
  avisarConexao.current = aoConectar;

  const [modo, setModo] = useState<"qr" | "codigo">("qr");
  const [conectado, setConectado] = useState(jaConectado);
  const [qr, setQr] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [numero, setNumero] = useState("");
  const [rodando, setRodando] = useState(false);
  const [expirou, setExpirou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const limpar = useCallback(() => {
    tentativa.current++;
    setQr(null);
    setCodigo((c) => {
      if (c) codigoAntigo.current = c;
      return null;
    });
    setErro(null);
    setExpirou(false);
    setRodando(false);
    setCopiado(false);
  }, []);

  const conectar = useCallback(
    async (iniciar: () => Promise<ResultadoConexao>) => {
      limpar();
      const atual = tentativa.current;
      setRodando(true);
      const fim = Date.now() + LIMITE_CONEXAO;
      let falhas = 0;

      for (let acao = iniciar; ; acao = acompanharWhatsapp) {
        let r: ResultadoConexao;
        try {
          r = await acao();
        } catch {
          r = { tipo: "erro", mensagem: "Não foi possível falar com o portal. Tente de novo." };
        }
        if (tentativa.current !== atual) return;

        if (r.tipo === "conectado") {
          setConectado(true);
          avisarConexao.current();
          break;
        }
        setConectado(false);
        if (r.tipo === "erro") {
          // Durante o acompanhamento, tolera falhas passageiras.
          if (acao === iniciar || ++falhas >= 3) {
            setQr(null);
            setCodigo(null);
            setErro(r.mensagem);
            break;
          }
        } else {
          falhas = 0;
          if (r.qr) setQr(r.qr);
          if (r.codigo && r.codigo !== codigoAntigo.current) setCodigo(r.codigo);
        }
        if (Date.now() > fim) {
          setExpirou(true);
          break;
        }
        await new Promise((ok) => setTimeout(ok, INTERVALO_CONEXAO));
        if (tentativa.current !== atual) return;
      }
      setRodando(false);
    },
    [limpar]
  );

  useEffect(() => {
    if (!dialogo.current?.open) dialogo.current?.showModal();
    // O status do topo pode estar atrasado. Se já houver conexão, isto só a confirma.
    void conectar(conectarPorQrCode);
    return () => {
      tentativa.current++;
    };
  }, [conectar]);

  function trocarModo(novo: "qr" | "codigo") {
    if (novo === modo) return;
    setModo(novo);
    if (novo === "qr") void conectar(conectarPorQrCode);
    else limpar();
  }

  const codigoFormatado =
    codigo?.length === 8 ? `${codigo.slice(0, 4)}-${codigo.slice(4)}` : codigo;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo ?? "");
      setCopiado(true);
    } catch {
      // Sem permissão: o código continua visível para digitar.
    }
  }

  const passos =
    modo === "qr"
      ? ["Abra o WhatsApp no celular.", "Toque em Aparelhos conectados e em Conectar um aparelho.", "Aponte a câmera para o QR Code."]
      : ["Abra o WhatsApp no celular.", "Toque em Aparelhos conectados e em Conectar um aparelho.", "Escolha Conectar com número de telefone e digite o código."];

  return (
    <dialog
      ref={dialogo}
      onClose={aoFechar}
      aria-labelledby="titulo-whatsapp"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 text-ink shadow-bar backdrop:bg-ink/40"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id="titulo-whatsapp" className="font-display text-[19px] font-semibold tracking-[-0.02em]">
          {conectado ? "WhatsApp conectado" : "Conectar WhatsApp"}
        </h2>
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-canvas hover:text-ink"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {conectado ? (
        <p className="text-sm leading-relaxed text-muted" role="status">
          As cobranças saem pelo número conectado. Para trocar de número, remova o
          aparelho em Aparelhos conectados, no celular, e conecte de novo aqui.
        </p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1">
            {(["qr", "codigo"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={modo === m}
                onClick={() => trocarModo(m)}
                className={`rounded-md px-3 py-2 text-[13px] font-semibold transition ${
                  modo === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {m === "qr" ? "QR Code" : "Código de pareamento"}
              </button>
            ))}
          </div>

          {modo === "codigo" && (
            <form
              className="mb-5"
              onSubmit={(e) => {
                e.preventDefault();
                void conectar(() => conectarPorCodigo(numero));
              }}
            >
              <label htmlFor="numeroWhatsapp" className="mb-1.5 block text-[13px] font-semibold">
                Número do WhatsApp, com DDD
              </label>
              <div className="flex gap-2">
                <div className="flex min-w-0 flex-1 items-center rounded-lg border border-line focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/12">
                  <span className="pl-3 text-sm text-muted">+55</span>
                  <input
                    id="numeroWhatsapp"
                    type="tel"
                    required
                    autoFocus
                    autoComplete="off"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    placeholder="44 99999-9999"
                    className="tnum w-full min-w-0 bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-muted/70"
                  />
                </div>
                <button type="submit" disabled={rodando && !codigo} className={botao}>
                  Gerar código
                </button>
              </div>
            </form>
          )}

          <div aria-live="polite">
            {erro ? (
              <p className="mb-5 rounded-xl bg-overdue/5 px-4 py-3 text-sm font-medium text-overdue" role="alert">
                {erro}
              </p>
            ) : expirou ? (
              <p className="mb-5 rounded-xl bg-canvas px-4 py-3 text-sm text-muted">
                O tempo para conectar acabou.
              </p>
            ) : modo === "qr" ? (
              <div className="mx-auto mb-5 grid h-60 w-60 place-items-center rounded-xl border border-line">
                {qr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr} alt="QR Code para conectar o WhatsApp" className="h-56 w-56" />
                ) : (
                  <span className="text-sm text-muted">Gerando QR Code…</span>
                )}
              </div>
            ) : codigo ? (
              <div className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-brand-soft px-4 py-3">
                <span className="font-display text-[26px] font-semibold tracking-[0.08em] text-brand-strong">
                  {codigoFormatado}
                </span>
                <button type="button" onClick={copiar} className="text-sm font-semibold text-brand-strong hover:underline">
                  {copiado ? "Copiado" : "Copiar"}
                </button>
              </div>
            ) : rodando ? (
              <p className="mb-5 text-sm text-muted">Gerando código…</p>
            ) : null}
          </div>

          {(erro || expirou) && modo === "qr" ? (
            <button type="button" onClick={() => void conectar(conectarPorQrCode)} className={botao}>
              {expirou ? "Gerar novo código" : "Tentar de novo"}
            </button>
          ) : (
            <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted">
              {passos.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          )}
        </>
      )}
    </dialog>
  );
}
