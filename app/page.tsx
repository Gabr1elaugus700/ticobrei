import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { getTenantAtual, credenciaisOmie } from "@/lib/tenant";
import { listarAVencer, mapaClientes } from "@/lib/omie";
import { normalizar, type TituloRow } from "@/lib/boletos";
import { BoletosTable } from "@/components/BoletosTable";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as {
    name?: string | null;
    email?: string | null;
    tenantSlug?: string;
    role?: string;
  };

  const tenant = await getTenantAtual();

  let rows: TituloRow[] = [];
  let erro: string | null = null;

  if (!tenant) {
    erro = "Tenant não encontrado para este usuário.";
  } else {
    try {
      const creds = credenciaisOmie(tenant);
      const [titulos, nomes] = await Promise.all([
        listarAVencer(creds),
        mapaClientes(creds).catch(() => new Map<string, string>()),
      ]);
      rows = titulos.map((t) => normalizar(t, nomes));
    } catch (e) {
      erro = e instanceof Error ? e.message : "Falha ao consultar a Omie.";
    }
  }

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
            <p className="font-semibold text-brand-ink">
              {tenant?.nome ?? "TicoBrei"}
            </p>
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

      <main className="mx-auto max-w-6xl p-6">
        <h1 className="mb-1 text-2xl font-semibold text-brand-ink">
          Boletos a vencer
        </h1>
        <p className="mb-6 text-brand-ink/60">
          Revise os títulos, filtre por cliente ou tipo e selecione o que deseja
          preparar para envio.
        </p>

        <BoletosTable rows={rows} erro={erro} />
      </main>
    </div>
  );
}
