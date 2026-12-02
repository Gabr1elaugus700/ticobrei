import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  if (user.role !== "super_admin") {
    return (
      <div className="min-h-screen">
        <AppHeader
          tenantNome={tenant.nome}
          email={user.email}
          role={user.role}
          active="admin"
        />
        <main className="mx-auto max-w-2xl p-6">
          <div className="rounded-xl bg-tico-pele/30 px-4 py-3 text-sm text-brand-ink">
            Área restrita ao super-admin.
          </div>
        </main>
      </div>
    );
  }

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { users: true, batches: true } } },
  });

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="admin"
      />

      <main className="mx-auto max-w-5xl p-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="mb-1 text-2xl font-semibold text-brand-ink">
              Escritórios
            </h1>
            <p className="text-brand-ink/60">
              Todos os tenants da plataforma.
            </p>
          </div>
          <Link
            href="/admin/novo"
            className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-strong"
          >
            + Novo escritório
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-brand-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-brand-soft bg-brand-soft/30 text-left text-xs uppercase tracking-wide text-brand-ink/60">
                <th className="px-4 py-3">Escritório</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Usuários</th>
                <th className="px-4 py-3">Lotes</th>
                <th className="px-4 py-3">Criado</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <tr
                  key={t.id}
                  className="border-b border-brand-soft/60 last:border-0"
                >
                  <td className="px-4 py-3 font-medium text-brand-ink">
                    {t.nome}
                  </td>
                  <td className="px-4 py-3 text-brand-ink/70">{t.slug}</td>
                  <td className="px-4 py-3 text-brand-ink/70">
                    {t._count.users}
                  </td>
                  <td className="px-4 py-3 text-brand-ink/70">
                    {t._count.batches}
                  </td>
                  <td className="px-4 py-3 text-brand-ink/70">
                    {t.createdAt.toLocaleDateString("pt-BR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
