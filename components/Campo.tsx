"use client";

import { createContext, useContext } from "react";
import { digits } from "@/lib/format";
import { MASCARAS, type Mascara } from "@/lib/mascaras";

const field =
  "w-full rounded-lg border bg-surface px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:ring-4";
const normal = "border-line focus:border-brand focus:ring-brand/12";
const invalido = "border-overdue focus:border-overdue focus:ring-overdue/12";

/** Classes de um campo de texto, conforme tenha erro ou não. */
export function classeCampo(erro?: string): string {
  return `${field} ${erro ? invalido : normal}`;
}

/** Mensagem de erro de cada campo do formulário, pelo `name`. */
export const ErrosDoFormulario = createContext<Record<string, string>>({});

/** Dica ou erro abaixo do campo; o `id` liga o texto ao campo no leitor de tela. */
export function AjudaCampo({ id, erro, dica }: { id: string; erro?: string; dica?: string }) {
  if (!erro && !dica) return null;
  return (
    <p id={id} className={`mt-1.5 text-[12px] ${erro ? "font-medium text-overdue" : "text-muted"}`}>
      {erro ?? dica}
    </p>
  );
}

/** Aplica a máscara mantendo o cursor depois do mesmo dígito. */
function mascarar(el: HTMLInputElement, mascara: Mascara) {
  const antes = el.value;
  const depois = MASCARAS[mascara](antes);
  if (depois === antes) return;
  const cursor = el.selectionStart ?? antes.length;
  const noFim = cursor >= antes.length;
  const digitosAntes = digits(antes.slice(0, cursor)).length;
  el.value = depois;
  if (noFim) return;
  let pos = 0;
  for (let vistos = 0; pos < depois.length && vistos < digitosAntes; pos++) {
    if (/\d/.test(depois[pos])) vistos++;
  }
  el.setSelectionRange(pos, pos);
}

/** Campo de texto padrão: rótulo, máscara, dica e erro. */
export function Campo({
  name,
  rotulo,
  dica,
  mascara,
  onChange,
  required,
  ...rest
}: {
  name: string;
  rotulo: string;
  dica?: string;
  mascara?: Mascara;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const erro = useContext(ErrosDoFormulario)[name];
  const ajuda = `${name}-ajuda`;
  const numerico = mascara && mascara !== "uf" && mascara !== "dinheiro";
  return (
    <div>
      <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor={name}>
        {rotulo}
      </label>
      <input
        id={name}
        name={name}
        className={`${classeCampo(erro)} ${numerico ? "tnum" : ""}`}
        inputMode={numerico ? "numeric" : undefined}
        aria-required={required}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro || dica ? ajuda : undefined}
        onChange={(e) => {
          if (mascara) mascarar(e.target, mascara);
          onChange?.(e);
        }}
        {...rest}
      />
      <AjudaCampo id={ajuda} erro={erro} dica={dica} />
    </div>
  );
}
