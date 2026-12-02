import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";

export default async function Home() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as {
    name?: string | null;
    email?: string | null;
    tenantSlug?: string;
    role?: string;
  };

  async function sair() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-brand-soft bg-white px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-primary font-bold text-white">
            T
          </div>
          <div>
            <p className="font-semibold text-brand-ink">TicoBrei</p>
            <p className="text-xs text-brand-ink/60">
              {user.tenantSlug ?? "—"} · {user.role ?? "—"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-brand-ink/70">{user.email}</span>
          <form action={sair}>
            <button className="rounded-lg border border-brand-soft px-3 py-1.5 text-sm font-medium text-brand-ink transition hover:bg-brand-soft/50">
              Sair
            </button>
          </form>
        </div>
      </header>

      <main className="p-6">
        <h1 className="mb-1 text-2xl font-semibold text-brand-ink">
          Boletos a vencer
        </h1>
        <p className="mb-6 text-brand-ink/60">
          Olá, {user.name}. A listagem da Omie, os filtros e o disparo entram nas
          próximas fases.
        </p>

        <div className="rounded-2xl border border-dashed border-brand-primary/30 bg-brand-soft/30 p-10 text-center">
          <p className="text-brand-strong">
            🚧 Casca pronta (Fase 0). Próximo: listar os títulos a vencer da Omie.
          </p>
        </div>
      </main>
    </div>
  );
}
