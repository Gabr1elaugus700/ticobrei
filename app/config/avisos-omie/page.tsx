import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { TOPICOS_LOTE_DO_DIA } from "@/lib/omie-webhook";
import { AppHeader } from "@/components/AppHeader";

export const dynamic = "force-dynamic";

const LIMITE = 100;

const STATUS: Record<string, { label: string; cls: string }> = {
  pendente: { label: "Pendente", cls: "bg-soon/10 text-soon" },
  processado: { label: "Processado", cls: "bg-received/10 text-received" },
  ignorado: { label: "Ignorado", cls: "bg-canvas text-muted" },
  erro: { label: "Erro", cls: "bg-overdue/10 text-overdue" },
};

const quando = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export default async function AvisosOmiePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };
  if (user.role !== "admin_escritorio" && user.role !== "super_admin") {
    redirect("/config");
  }

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const params = await searchParams;
  const filtro =
    typeof params.status === "string" && Object.hasOwn(STATUS, params.status)
      ? params.status
      : null;

  const [contagem, avisos] = await Promise.all([
    prisma.omieEvento.groupBy({
      by: ["status"],
      where: { tenantId: tenant.id },
      _count: true,
    }),
    // Sem o corpo: ele tem dados de clientes.
    prisma.omieEvento.findMany({
      where: { tenantId: tenant.id, ...(filtro ? { status: filtro } : {}) },
      orderBy: { recebidoEm: "desc" },
      take: LIMITE,
      select: { id: true, topico: true, status: true, motivo: true, recebidoEm: true },
    }),
  ]);
  const porStatus = new Map(contagem.map((c) => [c.status, c._count]));
  const total = contagem.reduce((s, c) => s + c._count, 0);
  const totalFiltro = filtro ? (porStatus.get(filtro) ?? 0) : total;

  const filtros = [
    { valor: null, label: "Todos", qtd: total },
    ...Object.entries(STATUS).map(([valor, s]) => ({
      valor,
      label: s.label,
      qtd: porStatus.get(valor) ?? 0,
    })),
  ];

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="config"
      />

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <Link href="/config" className="text-[13px] font-medium text-muted hover:text-ink">
          ← Configurações
        </Link>
        <h1 className="mt-3 font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
          Avisos da Omie
        </h1>
        <p className="mt-1 text-[14px] text-muted">
          Nesta fase, os avisos são apenas registrados. Os pendentes ainda não
          geram lote.
        </p>

        {!tenant.loteDoDia && (
          <p className="mt-5 rounded-xl bg-soon/10 px-4 py-3 text-[13px] font-medium text-ink">
            O recebimento está desligado nas configurações. Novos avisos não
            serão registrados.
          </p>
        )}

        <nav className="mb-4 mt-6 flex flex-wrap gap-2" aria-label="Filtrar por status">
          {filtros.map((f) => (
            <Link
              key={f.label}
              href={f.valor ? `/config/avisos-omie?status=${f.valor}` : "/config/avisos-omie"}
              aria-current={f.valor === filtro ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                f.valor === filtro
                  ? "bg-brand-soft text-brand-strong"
                  : "text-muted hover:bg-surface hover:text-ink"
              }`}
            >
              {f.label} <span className="tnum">{f.qtd}</span>
            </Link>
          ))}
        </nav>

        <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
          {avisos.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted">
              {filtro ? "Nenhum aviso com este status." : "Nenhum aviso recebido ainda."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[14px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                    <th className="px-4 py-3 pl-5">Recebido</th>
                    <th className="px-3 py-3">Evento</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 pr-5">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {avisos.map((a) => {
                    const st = STATUS[a.status] ?? STATUS.ignorado;
                    const nome = a.topico ? TOPICOS_LOTE_DO_DIA.get(a.topico) : null;
                    return (
                      <tr key={a.id} className="border-b border-line last:border-0">
                        <td className="whitespace-nowrap px-4 py-3 pl-5 text-muted tnum">
                          {quando.format(a.recebidoEm)}
                        </td>
                        <td className="max-w-[320px] break-words px-3 py-3 text-ink">
                          {nome ?? a.topico ?? "Não identificado"}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 pr-5 text-muted">{a.motivo ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {totalFiltro > LIMITE && (
          <p className="mt-3 text-[12px] text-muted">
            Mostrando os {LIMITE} mais recentes de {totalFiltro}.
          </p>
        )}
      </main>
    </div>
  );
}
