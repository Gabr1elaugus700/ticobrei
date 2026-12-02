import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTenantAtual, credenciaisOmie } from "@/lib/tenant";
import { listarAVencer, mapaClientes } from "@/lib/omie";
import { normalizar, type TituloRow } from "@/lib/boletos";
import { BoletosTable } from "@/components/BoletosTable";
import { AppHeader } from "@/components/AppHeader";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as {
    name?: string | null;
    email?: string | null;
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

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant?.nome ?? "TicoBrei"}
        email={user.email}
        role={user.role}
        active="boletos"
      />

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
