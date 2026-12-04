import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";
import { NovoTenantForm } from "@/components/NovoTenantForm";

export const dynamic = "force-dynamic";

export default async function NovoTenantPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  if (user.role !== "super_admin") {
    return (
      <div className="min-h-screen">
        <AppHeader tenantNome={tenant.nome} email={user.email} role={user.role} active="admin" />
        <main className="mx-auto max-w-2xl px-5 py-10 sm:px-8">
          <div className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted shadow-card">
            Área restrita ao super-admin.
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppHeader tenantNome={tenant.nome} email={user.email} role={user.role} active="admin" />

      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <Link
          href="/admin"
          className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 18-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Escritórios
        </Link>
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
          Novo escritório
        </h1>
        <p className="mb-8 mt-1 text-[14px] text-muted">
          As credenciais são criptografadas ao salvar.
        </p>

        <NovoTenantForm />
      </main>
    </div>
  );
}
