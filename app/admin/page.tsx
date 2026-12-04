import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";

export const dynamic = "force-dynamic";

function Restrito({
  tenantNome,
  email,
  role,
}: {
  tenantNome: string;
  email?: string | null;
  role?: string;
}) {
  return (
    <div className="min-h-screen">
      <AppHeader tenantNome={tenantNome} email={email} role={role} active="admin" />
      <main className="mx-auto max-w-2xl px-5 py-10 sm:px-8">
        <div className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted shadow-card">
          Área restrita ao super-admin.
        </div>
      </main>
    </div>
  );
}

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  if (user.role !== "super_admin") {
    return <Restrito tenantNome={tenant.nome} email={user.email} role={user.role} />;
  }

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { users: true, batches: true } } },
  });

  return (
    <div className="min-h-screen">
      <AppHeader tenantNome={tenant.nome} email={user.email} role={user.role} active="admin" />

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
              Escritórios
            </h1>
            <p className="mt-1 text-[14px] text-muted">
              Todos os tenants da plataforma Orien.
            </p>
          </div>
          <Link
            href="/admin/novo"
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            Novo escritório
          </Link>
        </div>

        <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                  <th className="px-4 py-3 pl-5">Escritório</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3 text-right">Usuários</th>
                  <th className="px-4 py-3 text-right">Lotes</th>
                  <th className="px-4 py-3">Criado</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t.id} className="border-b border-line last:border-0 transition hover:bg-canvas">
                    <td className="px-4 py-3.5 pl-5">
                      <div className="flex items-center gap-3">
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-[12px] font-semibold text-brand-strong">
                          {t.nome.trim().slice(0, 2).toUpperCase()}
                        </span>
                        <span className="font-semibold text-ink">{t.nome}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-canvas px-2 py-0.5 font-display text-[12px] text-muted">
                        {t.slug}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-muted tnum">{t._count.users}</td>
                    <td className="px-4 py-3.5 text-right text-muted tnum">{t._count.batches}</td>
                    <td className="px-4 py-3.5 text-muted tnum">
                      {t.createdAt.toLocaleDateString("pt-BR")}
                    </td>
                  </tr>
                ))}
                {tenants.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-14 text-center text-muted">
                      Nenhum escritório ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
