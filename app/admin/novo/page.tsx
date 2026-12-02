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

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="admin"
      />

      <main className="mx-auto max-w-2xl p-6">
        <Link
          href="/admin"
          className="mb-4 inline-block text-sm text-brand-ink/60 hover:underline"
        >
          ← Escritórios
        </Link>
        <h1 className="mb-1 text-2xl font-semibold text-brand-ink">
          Novo escritório
        </h1>
        <p className="mb-6 text-brand-ink/60">
          As credenciais são criptografadas ao salvar.
        </p>

        <NovoTenantForm />
      </main>
    </div>
  );
}
