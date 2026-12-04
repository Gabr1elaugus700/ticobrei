"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { GrupoTipo, TituloRow } from "@/lib/boletos";
import {
  formatBRL,
  parseDataOmie,
  diasAteVencer,
  situacaoVenc,
  type SituacaoTone,
} from "@/lib/format";
import { criarLote } from "@/app/actions/lotes";

type FiltroTipo = "todos" | "boleto" | "pix";

function inputToDate(v: string): Date | null {
  if (!v) return null;
  const [y, m, d] = v.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

const BADGE: Record<GrupoTipo, string> = {
  boleto: "bg-brand-soft text-brand-strong",
  pix: "bg-received/10 text-received",
  outro: "bg-canvas text-muted",
};

const PILL: Record<SituacaoTone, { wrap: string; dot: string; txt: string }> = {
  prazo: { wrap: "bg-canvas text-ink", dot: "#B9B2FF", txt: "text-ink" },
  soon: { wrap: "bg-soon/10 text-soon", dot: "#E8913A", txt: "text-soon" },
  overdue: { wrap: "bg-overdue/10 text-overdue", dot: "#E0475B", txt: "text-overdue" },
};

const campo =
  "rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink shadow-sm outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/12";

export function BoletosTable({ rows, erro }: { rows: TituloRow[]; erro: string | null }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isCreating, startCreating] = useTransition();

  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());

  const filtradas = useMemo(() => {
    const termo = q.trim().toLowerCase();
    const dDe = inputToDate(de);
    const dAte = inputToDate(ate);
    return rows.filter((r) => {
      if (tipo !== "todos" && r.grupo !== tipo) return false;
      if (termo) {
        const alvo = `${r.clienteNome} ${r.codCliente}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      if (dDe || dAte) {
        const venc = parseDataOmie(r.vencimento);
        if (!venc) return false;
        if (dDe && venc < dDe) return false;
        if (dAte && venc > dAte) return false;
      }
      return true;
    });
  }, [rows, q, tipo, de, ate]);

  const selecionadas = filtradas.filter((r) => sel.has(r.codLancamento));
  const totalSel = selecionadas.reduce((s, r) => s + r.valor, 0);
  const todasSelecionadas =
    filtradas.length > 0 && selecionadas.length === filtradas.length;
  const algumasSelecionadas =
    selecionadas.length > 0 && selecionadas.length < filtradas.length;

  function toggle(cod: string) {
    setSel((prev) => {
      const next = new Set(prev);
      next.has(cod) ? next.delete(cod) : next.add(cod);
      return next;
    });
  }

  function toggleTodas() {
    setSel((prev) => {
      const next = new Set(prev);
      if (todasSelecionadas) filtradas.forEach((r) => next.delete(r.codLancamento));
      else filtradas.forEach((r) => next.add(r.codLancamento));
      return next;
    });
  }

  function limpar() {
    setQ("");
    setTipo("todos");
    setDe("");
    setAte("");
  }

  if (erro) {
    return (
      <div className="rounded-2xl border border-overdue/20 bg-overdue/5 p-6">
        <p className="font-semibold text-overdue">
          Não consegui carregar os títulos da Omie.
        </p>
        <p className="mt-1 text-sm text-overdue/90">{erro}</p>
        <p className="mt-3 text-sm text-muted">
          Confira as credenciais da Omie em{" "}
          <a href="/config" className="font-semibold text-brand hover:text-brand-strong">
            Configuração
          </a>{" "}
          e tente novamente.
        </p>
      </div>
    );
  }

  const chip = (valor: FiltroTipo, label: string) => (
    <button
      type="button"
      onClick={() => setTipo(valor)}
      className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
        tipo === valor ? "bg-ink text-white" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar cliente"
            className={`${campo} w-[210px] pl-9`}
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-1 shadow-sm">
          {chip("todos", "Todos")}
          {chip("boleto", "Boleto")}
          {chip("pix", "PIX")}
        </div>

        <div className="flex items-center gap-1.5">
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} aria-label="Vence de" className={`${campo} tnum`} />
          <span className="text-sm text-muted">até</span>
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Vence até" className={`${campo} tnum`} />
        </div>

        {(q || tipo !== "todos" || de || ate) && (
          <button type="button" onClick={limpar} className="text-[13px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline">
            Limpar
          </button>
        )}

        <button
          type="button"
          onClick={() => startTransition(() => router.refresh())}
          disabled={isPending}
          className="ml-auto inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[13px] font-semibold text-ink shadow-sm transition hover:bg-canvas disabled:opacity-50"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className={isPending ? "animate-spin" : ""}>
            <path d="M20 11a8 8 0 1 0-2.3 5.6M20 5v6h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {isPending ? "Atualizando…" : "Sincronizar"}
        </button>
      </div>

      {/* Tabela */}
      <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                <th className="w-12 py-3 pl-5 pr-2">
                  <input
                    type="checkbox"
                    checked={todasSelecionadas}
                    ref={(el) => {
                      if (el) el.indeterminate = algumasSelecionadas;
                    }}
                    onChange={toggleTodas}
                    aria-label="Selecionar todos"
                    className="h-[15px] w-[15px] rounded accent-brand"
                  />
                </th>
                <th className="px-3 py-3">Cliente</th>
                <th className="px-3 py-3">Tipo</th>
                <th className="px-3 py-3">Vencimento</th>
                <th className="px-3 py-3 text-right">Valor</th>
                <th className="px-3 py-3">Situação</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((r) => {
                const marcada = sel.has(r.codLancamento);
                const dias = diasAteVencer(r.vencimento);
                const s = situacaoVenc(dias);
                const pill = PILL[s.tone];
                return (
                  <tr
                    key={r.codLancamento}
                    onClick={() => toggle(r.codLancamento)}
                    className={`cursor-pointer border-b border-line transition last:border-0 hover:bg-canvas ${
                      marcada ? "bg-brand-soft/50" : ""
                    }`}
                  >
                    <td className="py-3.5 pl-5 pr-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={marcada}
                        onChange={() => toggle(r.codLancamento)}
                        aria-label={`Selecionar ${r.clienteNome || r.codCliente}`}
                        className="h-[15px] w-[15px] rounded accent-brand"
                      />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-semibold text-ink">
                        {r.clienteNome || `Cliente ${r.codCliente}`}
                      </div>
                      <div className="text-[12px] text-muted">
                        cód. {r.codCliente}
                        {r.numeroDocumento ? ` · ${r.numeroDocumento}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className={`inline-flex rounded-md px-2 py-0.5 text-[12px] font-semibold ${BADGE[r.grupo]}`}>
                        {r.tipoDoc || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className={`font-medium ${pill.txt}`}>{s.quando}</div>
                      <div className="text-[12px] text-muted tnum">{r.vencimento || "—"}</div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-display font-semibold text-ink tnum">
                      {formatBRL(r.valor)}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${pill.wrap}`}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: pill.dot }} />
                        {s.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filtradas.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center text-muted">
                    {rows.length === 0
                      ? "Nenhum título a vencer encontrado."
                      : "Nenhum título bate com os filtros."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Barra de ação */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-5 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-[14px] border border-line bg-ink px-5 py-3.5 text-white shadow-bar">
          <span className="text-[13.5px] text-white/80">
            {selecionadas.length > 0 ? (
              <>
                <strong className="font-semibold text-white">{selecionadas.length}</strong>{" "}
                selecionado{selecionadas.length > 1 ? "s" : ""} ·{" "}
                <span className="tnum">{formatBRL(totalSel)}</span>
              </>
            ) : (
              "Selecione os títulos que deseja cobrar."
            )}
          </span>
          <button
            type="button"
            disabled={selecionadas.length === 0 || isCreating}
            onClick={() =>
              startCreating(async () => {
                try {
                  await criarLote(
                    selecionadas.map((r) => ({
                      codLancamento: r.codLancamento,
                      codCliente: r.codCliente,
                      tipoDoc: r.tipoDoc,
                      valor: r.valor,
                      vencimento: r.vencimento,
                    }))
                  );
                } catch (e) {
                  alert(
                    "Não consegui criar o lote: " +
                      (e instanceof Error ? e.message : "erro desconhecido")
                  );
                }
              })
            }
            className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition enabled:hover:bg-brand-strong disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/45"
          >
            {isCreating
              ? "Preparando…"
              : selecionadas.length > 0
                ? `Preparar envio · ${selecionadas.length}`
                : "Preparar envio"}
          </button>
        </div>
      </div>
    </div>
  );
}
