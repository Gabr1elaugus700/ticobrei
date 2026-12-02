"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { GrupoTipo, TituloRow } from "@/lib/boletos";
import { formatBRL, parseDataOmie } from "@/lib/format";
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
  pix: "bg-tico-pele/40 text-brand-ink",
  outro: "bg-gray-100 text-gray-600",
};

export function BoletosTable({
  rows,
  erro,
}: {
  rows: TituloRow[];
  erro: string | null;
}) {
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
  const totalFiltrado = filtradas.reduce((s, r) => s + r.valor, 0);
  const totalSel = selecionadas.reduce((s, r) => s + r.valor, 0);
  const todasSelecionadas =
    filtradas.length > 0 && selecionadas.length === filtradas.length;

  function toggle(cod: string) {
    setSel((prev) => {
      const next = new Set(prev);
      if (next.has(cod)) next.delete(cod);
      else next.add(cod);
      return next;
    });
  }

  function toggleTodas() {
    setSel((prev) => {
      const next = new Set(prev);
      if (todasSelecionadas) {
        filtradas.forEach((r) => next.delete(r.codLancamento));
      } else {
        filtradas.forEach((r) => next.add(r.codLancamento));
      }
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
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <p className="font-medium text-red-800">
          Não consegui carregar os títulos da Omie.
        </p>
        <p className="mt-1 text-sm text-red-700">{erro}</p>
        <p className="mt-3 text-sm text-red-700/80">
          Verifique as credenciais da Omie do escritório (podem ainda estar como
          placeholder no seed) e tente recarregar.
        </p>
      </div>
    );
  }

  const chip = (valor: FiltroTipo, label: string) => (
    <button
      type="button"
      onClick={() => setTipo(valor)}
      className={`rounded-full px-3 py-1 text-sm font-medium transition ${
        tipo === valor
          ? "bg-brand-primary text-white"
          : "bg-white text-brand-ink ring-1 ring-brand-soft hover:bg-brand-soft/40"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      {/* Barra de filtros */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-soft">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs font-medium text-brand-ink/70">
            Cliente (nome ou código)
          </label>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar cliente..."
            className="w-full rounded-lg border border-brand-soft px-3 py-2 text-sm outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-brand-ink/70">
            Vence de
          </label>
          <input
            type="date"
            value={de}
            onChange={(e) => setDe(e.target.value)}
            className="rounded-lg border border-brand-soft px-3 py-2 text-sm outline-none focus:border-brand-primary"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-brand-ink/70">
            até
          </label>
          <input
            type="date"
            value={ate}
            onChange={(e) => setAte(e.target.value)}
            className="rounded-lg border border-brand-soft px-3 py-2 text-sm outline-none focus:border-brand-primary"
          />
        </div>
        <div className="flex items-center gap-2 pb-0.5">
          {chip("todos", "Todos")}
          {chip("boleto", "Boleto")}
          {chip("pix", "PIX")}
        </div>
        <button
          type="button"
          onClick={limpar}
          className="pb-0.5 text-sm text-brand-ink/60 underline-offset-2 hover:underline"
        >
          Limpar
        </button>
        <button
          type="button"
          onClick={() => startTransition(() => router.refresh())}
          disabled={isPending}
          className="ml-auto rounded-lg border border-brand-soft px-3 py-2 text-sm font-medium text-brand-ink transition hover:bg-brand-soft/40 disabled:opacity-50"
        >
          {isPending ? "Atualizando..." : "↻ Atualizar"}
        </button>
      </div>

      {/* Resumo */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-1 text-sm text-brand-ink/70">
        <span>
          <strong className="text-brand-ink">{filtradas.length}</strong> título(s)
          · {formatBRL(totalFiltrado)}
        </span>
        <span>
          Selecionados:{" "}
          <strong className="text-brand-strong">{selecionadas.length}</strong> ·{" "}
          {formatBRL(totalSel)}
        </span>
      </div>

      {/* Tabela */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-brand-soft">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-brand-soft bg-brand-soft/30 text-left text-xs uppercase tracking-wide text-brand-ink/60">
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={todasSelecionadas}
                  onChange={toggleTodas}
                  aria-label="Selecionar todos"
                  className="h-4 w-4 accent-brand-primary"
                />
              </th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map((r) => {
              const marcada = sel.has(r.codLancamento);
              return (
                <tr
                  key={r.codLancamento}
                  onClick={() => toggle(r.codLancamento)}
                  className={`cursor-pointer border-b border-brand-soft/60 transition last:border-0 hover:bg-brand-soft/20 ${
                    marcada ? "bg-brand-soft/30" : ""
                  }`}
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={() => toggle(r.codLancamento)}
                      className="h-4 w-4 accent-brand-primary"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-brand-ink">
                      {r.clienteNome || `Cliente ${r.codCliente}`}
                    </div>
                    <div className="text-xs text-brand-ink/50">
                      cód. {r.codCliente}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[r.grupo]}`}
                    >
                      {r.tipoDoc || "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-brand-ink/80">{r.vencimento || "—"}</td>
                  <td className="px-4 py-3 text-right font-medium text-brand-ink">
                    {formatBRL(r.valor)}
                  </td>
                  <td className="px-4 py-3 text-brand-ink/70">
                    {r.numeroDocumento ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-brand-ink/70">{r.status || "—"}</td>
                </tr>
              );
            })}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-brand-ink/50">
                  {rows.length === 0
                    ? "Nenhum título a vencer encontrado."
                    : "Nenhum título bate com os filtros."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Ação (envio real: Fase 2/3) */}
      <div className="sticky bottom-4 flex items-center justify-between rounded-2xl bg-brand-ink px-5 py-3 text-white shadow-lg">
        <span className="text-sm">
          {selecionadas.length > 0
            ? `${selecionadas.length} selecionado(s) · ${formatBRL(totalSel)}`
            : "Selecione os títulos que deseja preparar para envio."}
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
          className="rounded-lg bg-brand-success px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isCreating ? "Preparando..." : "Preparar envio →"}
        </button>
      </div>
    </div>
  );
}
