"use client";

import { useTransition } from "react";
import { dispararLote } from "@/app/actions/lotes";

export function DispararButton({
  batchId,
  disabled,
}: {
  batchId: string;
  disabled?: boolean;
}) {
  const [isPending, start] = useTransition();

  return (
    <button
      type="button"
      disabled={disabled || isPending}
      onClick={() => {
        if (!window.confirm("Disparar o envio deste lote agora?")) return;
        start(async () => {
          try {
            await dispararLote(batchId);
          } catch (e) {
            alert(
              "Falha ao disparar: " +
                (e instanceof Error ? e.message : "erro desconhecido")
            );
          }
        });
      }}
      className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h14m0 0-5-5m5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      {isPending ? "Disparando…" : "Disparar lote"}
    </button>
  );
}
