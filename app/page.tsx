import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual, credenciaisOmie } from "@/lib/tenant";
import { listarTitulos, mapaClientes } from "@/lib/omie";
import { normalizar, type TituloRow } from "@/lib/boletos";
import {
  parseFiltros,
  type FiltrosTitulos,
  type SearchParamsInput,
} from "@/lib/filtros";
import { diasAteVencer } from "@/lib/format";
import { BoletosTable } from "@/components/BoletosTable";
import { AppHeader } from "@/components/AppHeader";
import { ReceberHero } from "@/components/ReceberHero";
import { EnviadosRecentes, type LoteResumo } from "@/components/EnviadosRecentes";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParamsInput>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as {
    name?: string | null;
    email?: string | null;
    role?: string;
  };

  const tenant = await getTenantAtual();
  const filtros: FiltrosTitulos = parseFiltros(await searchParams);

  let rows: TituloRow[] = [];
  let erro: string | null = null;

  if (!tenant) {
    erro = "Tenant não encontrado para este usuário.";
  } else {
    try {
      const creds = credenciaisOmie(tenant);
      const [titulos, nomes] = await Promise.all([
        listarTitulos(creds, filtros),
        mapaClientes(creds).catch(() => new Map<string, string>()),
      ]);
      rows = titulos.map((t) => normalizar(t, nomes));
    } catch (e) {
      erro = e instanceof Error ? e.message : "Falha ao consultar a Omie.";
    }
  }

  // ── Agregados de recebíveis (a partir do recorte atual) ─────────────────
  const buckets = { prazo: 0, soon: 0, overdue: 0 };
  for (const r of rows) {
    const dias = diasAteVencer(r.vencimento);
    if (dias == null) buckets.prazo += r.valor;
    else if (dias < 0) buckets.overdue += r.valor;
    else if (dias <= 3) buckets.soon += r.valor;
    else buckets.prazo += r.valor;
  }
  const totalReceber = buckets.prazo + buckets.soon + buckets.overdue;

  // ── Envios do mês + recentes (a partir do banco) ────────────────────────
  let recentes: LoteResumo[] = [];
  let enviadoMes = 0;
  let cobrancasMes = 0;
  let entreguePct: number | null = null;
  let aguardando = 0;

  if (tenant) {
    const lotes = await prisma.sendBatch.findMany({
      where: { tenantId: tenant.id },
      orderBy: { criadoEm: "desc" },
      take: 20,
      include: {
        itens: { select: { valor: true, status: true, enviadoEm: true } },
      },
    });

    const agora = new Date();
    const noMes = (d: Date | null) =>
      !!d &&
      d.getFullYear() === agora.getFullYear() &&
      d.getMonth() === agora.getMonth();

    let itensMes = 0;
    let enviadosMes = 0;
    for (const l of lotes) {
      if (!noMes(l.criadoEm)) continue;
      for (const i of l.itens) {
        itensMes += 1;
        if (i.status === "enviado") {
          enviadosMes += 1;
          enviadoMes += Number(i.valor);
        } else if (i.status === "fila" || i.status === "enviando") {
          aguardando += 1;
        }
      }
    }
    cobrancasMes = enviadosMes;
    entreguePct = itensMes ? Math.round((enviadosMes / itensMes) * 100) : null;

    recentes = lotes.slice(0, 5).map((l) => ({
      id: l.id,
      criadoEm: l.criadoEm,
      status: l.status,
      itens: l.itens.length,
      enviados: l.itens.filter((i) => i.status === "enviado").length,
      erros: l.itens.filter((i) => i.status === "erro").length,
      total: l.itens.reduce((s, i) => s + Number(i.valor), 0),
    }));
  }

  const rotuloSituacao: Record<FiltrosTitulos["situacao"], string> = {
    AVENCER: "Recebíveis a vencer",
    ATRASADO: "Recebíveis atrasados",
    EMABERTO: "Recebíveis em aberto",
  };
  const tituloLista = rotuloSituacao[filtros.situacao];
  const agora = new Date();

  return (
    <div className="min-h-screen">
      <AppHeader
        tenantNome={tenant?.nome ?? "Orien"}
        email={user.email}
        role={user.role}
        active="boletos"
      />

      <main className="mx-auto max-w-6xl px-5 pb-32 pt-8 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">
              Recebíveis
            </h1>
            <p className="mt-0.5 text-[14px] text-muted">
              O que a Omie tem a receber e o que já foi cobrado no WhatsApp.
            </p>
          </div>
        </div>

        <ReceberHero
          temErro={!!erro}
          totalReceber={totalReceber}
          countReceber={rows.length}
          buckets={buckets}
          atualizadoEm={agora.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          })}
          mesLabel={agora.toLocaleDateString("pt-BR", { month: "long" })}
          enviadoMes={enviadoMes}
          cobrancasMes={cobrancasMes}
          entreguePct={entreguePct}
          aguardando={aguardando}
        />

        <section className="mt-10">
          <div className="mb-4">
            <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-ink">
              {tituloLista}
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Selecione os títulos e prepare o envio no WhatsApp.
            </p>
          </div>
          <BoletosTable rows={rows} erro={erro} filtros={filtros} />
        </section>

        <section className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-ink">
              Enviado recentemente
            </h2>
            <Link
              href="/lotes"
              className="text-[13px] font-semibold text-brand transition hover:text-brand-strong"
            >
              Ver todos os envios
            </Link>
          </div>
          <EnviadosRecentes lotes={recentes} />
        </section>
      </main>
    </div>
  );
}
