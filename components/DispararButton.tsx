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
      className="rounded-lg bg-brand-success px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-40"
    >
      {isPending ? "Disparando..." : "Disparar lote →"}
    </button>
  );
}
