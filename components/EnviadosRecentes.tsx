import Link from "next/link";
import { formatBRL } from "@/lib/format";

export type LoteResumo = {
  id: string;
  criadoEm: Date;
  status: string; // rascunho | enviando | concluido
  itens: number;
  enviados: number;
  erros: number;
  total: number;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  concluido: { label: "Concluído", cls: "bg-received/10 text-received" },
  enviando: { label: "Enviando", cls: "bg-soon/10 text-soon" },
  rascunho: { label: "Rascunho", cls: "bg-canvas text-muted" },
};

function quando(d: Date): string {
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const mesmoDia = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (mesmoDia(d, hoje)) return `Hoje, ${hora}`;
  if (mesmoDia(d, ontem)) return `Ontem, ${hora}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${hora}`;
}

export function EnviadosRecentes({ lotes }: { lotes: LoteResumo[] }) {
  if (lotes.length === 0) {
    return (
      <div className="rounded-[16px] border border-line bg-surface p-10 text-center shadow-card">
        <p className="text-sm font-medium text-ink">Nenhum envio ainda</p>
        <p className="mt-1 text-sm text-muted">
          Selecione títulos a receber e prepare a primeira cobrança.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
      <ul className="divide-y divide-line">
        {lotes.map((l) => {
          const st = STATUS[l.status] ?? STATUS.rascunho;
          const pct = l.itens ? Math.round((l.enviados / l.itens) * 100) : 0;
          const barColor = l.status === "enviando" ? "#E8913A" : "#0E9F6E";
          return (
            <li key={l.id}>
              <Link href={`/lotes/${l.id}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-canvas">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5Z" stroke="#4B3BEB" strokeWidth="1.8" strokeLinejoin="round" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-ink">
                      {l.itens} {l.itens === 1 ? "cobrança" : "cobranças"}
                    </span>
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {quando(l.criadoEm)}
                    {l.erros > 0 && (
                      <>
                        {" · "}
                        <span className="font-semibold text-overdue">
                          {l.erros} com erro
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <div className="hidden w-40 sm:block">
                  <div className="mb-1 flex items-center justify-between text-[12px] text-muted">
                    <span>{l.enviados}/{l.itens} entregues</span>
                    <span className="tnum">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor }} />
                  </div>
                </div>
                <p className="w-28 shrink-0 text-right font-display text-[15px] font-semibold text-ink tnum">
                  {formatBRL(l.total)}
                </p>
                <svg className="hidden shrink-0 text-muted sm:block" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
