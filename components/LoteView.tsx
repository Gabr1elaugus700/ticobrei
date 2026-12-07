import Link from "next/link";
import type { ReactNode } from "react";
import { formatBRL } from "@/lib/format";
import { AutoRefresh } from "@/components/AutoRefresh";

export type LoteItemView = {
  id: string;
  codCliente: string;
  contato: string | null;
  tipoDoc: string;
  vencimento: string;
  valor: number;
  numeroWhatsapp: string | null;
  status: string;
  erroMsg: string | null;
};

const STATUS_ITEM: Record<string, { label: string; cls: string; dot: string }> = {
  fila: { label: "Na fila", cls: "bg-canvas text-muted", dot: "#9AA3B8" },
  enviando: { label: "Enviando", cls: "bg-soon/10 text-soon", dot: "#E8913A" },
  enviado: { label: "Enviado", cls: "bg-received/10 text-received", dot: "#0E9F6E" },
  erro: { label: "Erro", cls: "bg-overdue/10 text-overdue", dot: "#E0475B" },
  incerto: { label: "Incerto", cls: "bg-soon/10 text-soon", dot: "#B98A2E" },
};

const STATUS_LOTE: Record<string, { label: string; cls: string }> = {
  rascunho: { label: "Rascunho", cls: "bg-brand-soft text-brand-strong" },
  enviando: { label: "Enviando", cls: "bg-soon/10 text-soon" },
  concluido: { label: "Concluído", cls: "bg-received/10 text-received" },
  interrompido: { label: "Interrompido", cls: "bg-overdue/10 text-overdue" },
};

export type LoteEventoView = {
  id: string;
  tipo: string;
  mensagem: string | null;
  criadoEm: string; // já formatado (dd/mm hh:mm:ss)
};

const EVENTO_COR: Record<string, string> = {
  lote_iniciado: "#4B3BEB",
  item_enviado: "#0E9F6E",
  item_erro: "#E0475B",
  item_incerto: "#B98A2E",
  lote_retomado: "#4B3BEB",
  lote_interrompido: "#E0475B",
  lote_concluido: "#0E9F6E",
};

/**
 * Visual da tela de um lote (confirmação / acompanhamento).
 * Sem lógica de dados: recebe itens já normalizados e slots de ação.
 * Usado pela página real (/lotes/[id]) e pelas páginas de preview.
 */
export function LoteView({
  tenantNome,
  status,
  itens,
  autoRefresh = false,
  botaoRemover,
  slotDescartar,
  slotDisparar,
  slotReenviar,
  controle = false,
  totalItens,
  iniciadoEm,
  concluidoEm,
  travado = false,
  eventos,
  slotRetomar,
}: {
  tenantNome: string;
  status: string;
  itens: LoteItemView[];
  autoRefresh?: boolean;
  botaoRemover?: (itemId: string) => ReactNode;
  slotDescartar?: ReactNode;
  slotDisparar?: ReactNode;
  slotReenviar?: ReactNode;
  /** Controle de lote (log + retomada) — só a Orien por ora. */
  controle?: boolean;
  totalItens?: number | null;
  iniciadoEm?: string | null;
  concluidoEm?: string | null;
  travado?: boolean;
  eventos?: LoteEventoView[];
  slotRetomar?: ReactNode;
}) {
  const total = itens.reduce((s, i) => s + i.valor, 0);
  const enviados = itens.filter((i) => i.status === "enviado").length;
  const erros = itens.filter((i) => i.status === "erro").length;
  const incertos = itens.filter((i) => i.status === "incerto").length;
  const pendentes = itens.filter(
    (i) => i.status === "fila" || i.status === "enviando"
  ).length;
  const semTelefone = itens.filter((i) => !i.numeroWhatsapp).length;
  // Total "buscado" = snapshot no disparo, se houver; senão, os itens atuais.
  const buscado = controle && totalItens != null ? totalItens : itens.length;
  const pct = itens.length ? Math.round((enviados / itens.length) * 100) : 0;

  const isRascunho = status === "rascunho";
  const isEnviando = status === "enviando";

  return (
    <div className="min-h-screen">
      {isEnviando && autoRefresh && <AutoRefresh intervalMs={4000} />}

      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span
              className="grid h-8 w-8 place-items-center rounded-[10px] shadow-sm"
              style={{ background: "linear-gradient(135deg,#2A2275,#4B3BEB 55%,#FF9E6D 140%)" }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 15h18" stroke="white" strokeWidth="2" strokeLinecap="round" />
                <path d="M6.5 15a5.5 5.5 0 0 1 11 0" fill="rgba(255,255,255,.95)" />
              </svg>
            </span>
            <div>
              <p className="text-[14px] font-semibold text-ink">{tenantNome}</p>
              <p className="text-[12px] text-muted">
                {isRascunho ? "Confirmação do lote" : "Acompanhamento do envio"}
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink shadow-sm transition hover:bg-canvas"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 18-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Voltar
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-1 flex items-center gap-3">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
            {isRascunho ? "Revisar envio" : "Envio do lote"}
          </h1>
          <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${STATUS_LOTE[status]?.cls ?? "bg-canvas text-muted"}`}>
            {STATUS_LOTE[status]?.label ?? status}
          </span>
        </div>
        <p className="mb-6 text-[14px] text-muted">
          {isRascunho
            ? "Confira os destinatários antes de disparar. Remova o que não deve ser enviado."
            : isEnviando
              ? "Enviando… esta tela atualiza sozinha."
              : "Envio concluído."}
        </p>

        {/* Resumo */}
        <div className="mb-4 flex flex-wrap gap-x-10 gap-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <Stat rotulo={controle ? "Buscados" : "Itens"} valor={String(buscado)} />
          <Stat rotulo="Total" valor={formatBRL(total)} />
          <Stat rotulo="Enviados" valor={`${enviados}/${buscado}`} cor="text-received" />
          {controle && !isRascunho && (
            <Stat rotulo="Pendentes" valor={String(pendentes)} />
          )}
          {erros > 0 && <Stat rotulo="Erros" valor={String(erros)} cor="text-overdue" />}
          {incertos > 0 && (
            <Stat rotulo="Incertos" valor={String(incertos)} cor="text-soon" />
          )}
          {isRascunho && semTelefone > 0 && (
            <Stat rotulo="Sem telefone" valor={String(semTelefone)} cor="text-overdue" />
          )}
        </div>

        {controle && !isRascunho && (iniciadoEm || concluidoEm) && (
          <p className="mb-4 text-[12px] text-muted">
            {iniciadoEm && <>Iniciado em {iniciadoEm}</>}
            {iniciadoEm && concluidoEm && " · "}
            {concluidoEm && <>Concluído em {concluidoEm}</>}
          </p>
        )}

        {controle && travado && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-overdue/20 bg-overdue/5 px-4 py-3 text-sm text-ink">
            <svg className="mt-0.5 shrink-0 text-overdue" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <span>
              Este lote está marcado como <strong>enviando</strong> mas parou de dar sinal de vida — provavelmente o processo de envio caiu. Use <strong>Retomar envio</strong> para continuar de onde parou.
            </span>
          </div>
        )}

        {incertos > 0 && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-soon/20 bg-soon/5 px-4 py-3 text-sm text-ink">
            <svg className="mt-0.5 shrink-0 text-soon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <span>
              <strong>{incertos}</strong> item(ns) <strong>incerto(s)</strong>: o envio foi interrompido no meio e não dá pra confirmar se o WhatsApp chegou. Revise antes de reenviar para não duplicar o documento.
            </span>
          </div>
        )}

        {!isRascunho && (
          <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-received transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}

        {isRascunho && semTelefone > 0 && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-soon/20 bg-soon/5 px-4 py-3 text-sm text-ink">
            <svg className="mt-0.5 shrink-0 text-soon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <span>
              <strong className="font-semibold">{semTelefone}</strong> item(ns) sem telefone cadastrado na Omie — não serão enviados. Cadastre o telefone 1 do cliente ou remova o item.
            </span>
          </div>
        )}

        {/* Itens */}
        <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                  <th className="px-4 py-3 pl-5">Cliente</th>
                  <th className="px-3 py-3">Tipo</th>
                  <th className="px-3 py-3">Vencimento</th>
                  <th className="px-3 py-3 text-right">Valor</th>
                  <th className="px-3 py-3">Destino</th>
                  <th className="px-3 py-3">Status</th>
                  {isRascunho && botaoRemover && <th className="px-3 py-3" />}
                </tr>
              </thead>
              <tbody>
                {itens.map((item) => {
                  const st = STATUS_ITEM[item.status] ?? STATUS_ITEM.fila;
                  return (
                    <tr key={item.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3.5 pl-5">
                        <div className="font-semibold text-ink">
                          {item.contato || `Cliente ${item.codCliente}`}
                        </div>
                        <div className="text-[12px] text-muted">cód. {item.codCliente}</div>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="inline-flex rounded-md bg-brand-soft px-2 py-0.5 text-[12px] font-semibold text-brand-strong">
                          {item.tipoDoc || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-muted tnum">{item.vencimento || "—"}</td>
                      <td className="px-3 py-3.5 text-right font-display font-semibold text-ink tnum">
                        {formatBRL(item.valor)}
                      </td>
                      <td className="px-3 py-3.5">
                        {item.numeroWhatsapp ? (
                          <span className="text-ink/80 tnum">{item.numeroWhatsapp}</span>
                        ) : (
                          <span className="font-medium text-overdue">sem telefone</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${st.cls}`} title={item.erroMsg ?? undefined}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.dot }} />
                          {st.label}
                        </span>
                        {item.status === "erro" && item.erroMsg && (
                          <p className="mt-1 max-w-[240px] text-[12px] text-overdue/80">{item.erroMsg}</p>
                        )}
                      </td>
                      {isRascunho && botaoRemover && (
                        <td className="px-3 py-3.5 text-right">{botaoRemover(item.id)}</td>
                      )}
                    </tr>
                  );
                })}
                {itens.length === 0 && (
                  <tr>
                    <td colSpan={isRascunho && botaoRemover ? 7 : 6} className="px-4 py-14 text-center text-muted">
                      Lote vazio. Volte à lista e selecione os títulos.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ações */}
        <div className="mt-6 flex items-center justify-between gap-4">
          {isRascunho ? (
            <>
              <div>{slotDescartar}</div>
              <div>{slotDisparar}</div>
            </>
          ) : isEnviando ? (
            <div className="ml-auto flex items-center gap-4">
              {travado ? (
                slotRetomar
              ) : (
                <span className="flex items-center gap-2 text-sm text-muted">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-received" />
                  Enviando ({enviados}/{buscado})…
                </span>
              )}
            </div>
          ) : status === "interrompido" ? (
            <div className="ml-auto flex items-center gap-4">
              <span className="text-sm text-muted">
                Interrompido: {enviados}/{buscado} enviado(s), {pendentes} pendente(s).
              </span>
              {slotRetomar}
            </div>
          ) : (
            <div className="ml-auto flex items-center gap-4">
              <span className="text-sm text-muted">
                Concluído: {enviados} enviado(s)
                {erros > 0 && `, ${erros} com erro`}
                {incertos > 0 && `, ${incertos} incerto(s)`}.
              </span>
              {slotReenviar}
            </div>
          )}
        </div>

        {/* Registro de log (timeline) */}
        {controle && eventos && eventos.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-3 font-display text-[16px] font-semibold text-ink">
              Registro do disparo
            </h2>
            <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
              <ul className="divide-y divide-line">
                {eventos.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 px-5 py-3 text-[13px]">
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                      style={{ background: EVENTO_COR[ev.tipo] ?? "#9AA3B8" }}
                    />
                    <span className="w-[130px] shrink-0 text-muted tnum">{ev.criadoEm}</span>
                    <span className="text-ink/90">{ev.mensagem ?? ev.tipo}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Stat({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div>
      <p className="text-[12px] text-muted">{rotulo}</p>
      <p className={`font-display text-[20px] font-semibold tnum ${cor ?? "text-ink"}`}>{valor}</p>
    </div>
  );
}
