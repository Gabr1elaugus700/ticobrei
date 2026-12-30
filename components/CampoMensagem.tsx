"use client";

import { useContext, useRef } from "react";
import { AjudaCampo, classeCampo, ErrosDoFormulario } from "@/components/Campo";

/** Texto de mensagem com variáveis clicáveis, inseridas na posição do cursor. */
export function CampoMensagem({
  name,
  rotulo,
  variaveis,
  defaultValue,
  rows,
  dica,
  onInserir,
  validar,
}: {
  name: string;
  rotulo: string;
  variaveis: readonly string[];
  defaultValue: string;
  rows: number;
  dica?: string;
  /** Inserir uma variável não dispara o onChange do formulário. */
  onInserir?: () => void;
  /** Validação nativa, para formulários sem erros por campo. */
  validar?: (valor: string) => string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const erro = useContext(ErrosDoFormulario)[name];
  const ajuda = `${name}-ajuda`;

  function inserir(v: string) {
    const ta = ref.current;
    if (!ta) return;
    ta.setRangeText(v, ta.selectionStart, ta.selectionEnd, "end");
    ta.focus();
    if (validar) ta.setCustomValidity(validar(ta.value));
    onInserir?.();
  }

  return (
    <div>
      <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor={name}>
        {rotulo}
      </label>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {variaveis.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => inserir(v)}
            className="rounded-md bg-brand-soft px-2 py-1 font-display text-[12px] font-medium text-brand-strong transition hover:bg-brand/15"
          >
            {v}
          </button>
        ))}
      </div>
      <textarea
        id={name}
        name={name}
        ref={ref}
        defaultValue={defaultValue}
        rows={rows}
        onChange={validar ? (e) => e.target.setCustomValidity(validar(e.target.value)) : undefined}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro || dica ? ajuda : undefined}
        className={`${classeCampo(erro)} resize-y font-display text-[13px] leading-relaxed`}
      />
      <AjudaCampo id={ajuda} erro={erro} dica={dica} />
    </div>
  );
}
