import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getTenantAtual } from "@/lib/tenant";
import { AppHeader } from "@/components/AppHeader";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatBRL } from "@/lib/format";
import { storage } from "@/lib/storage";
import {
  statusOnboarding,
  TONE_CLS,
  EM_ANDAMENTO,
  EST,
  ehErro,
} from "@/lib/onboarding/status";
import { ENVIO, podeReenviar, statusMigracao } from "@/lib/migracao/status";
import { retomarOnboarding, reenviarAssinatura, reenviarMigracao } from "@/app/actions/onboarding";

export const dynamic = "force-dynamic";

function dataHora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(d);
}

export default async function OnboardingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { email?: string | null; role?: string };

  const tenant = await getTenantAtual();
  if (!tenant) redirect("/login");

  const onb = await prisma.onboarding.findUnique({
    where: { id },
    include: { eventos: { orderBy: { criadoEm: "asc" } } },
  });
  if (!onb || onb.tenantId !== tenant.id) notFound();

  const st = statusOnboarding(onb.status);
  const emErro = ehErro(onb.status);
  const ehRecusa = onb.status === EST.erroAssinatura;

  // Server actions ligadas ao id.
  async function retomar() {
    "use server";
    await retomarOnboarding(id);
  }
  async function reenviar() {
    "use server";
    await reenviarAssinatura(id);
  }

  async function reenviarDocumentos() {
    "use server";
    await reenviarMigracao(id);
  }

  const envio = onb.migracaoStatus ? statusMigracao(onb.migracaoStatus) : null;
  const enviando =
    onb.migracaoStatus === ENVIO.pendente || onb.migracaoStatus === ENVIO.enviando;

  return (
    <div className="min-h-screen">
      {(EM_ANDAMENTO.has(onb.status) || enviando) && <AutoRefresh intervalMs={5000} />}
      <AppHeader
        tenantNome={tenant.nome}
        email={user.email}
        role={user.role}
        active="onboarding"
      />

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <Link
          href="/onboarding"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 18-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Contratos
        </Link>

        <div className="mb-1 flex items-center gap-3">
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-ink tnum">
            Contrato {onb.numero}
          </h1>
          <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLS[st.tone]}`}>
            {st.label}
          </span>
        </div>
        <p className="mb-6 text-[14px] text-muted">{onb.razao}</p>

        {emErro && onb.erroMsg && (
          <div className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-overdue/20 bg-overdue/5 px-4 py-3">
            <div className="flex items-start gap-2.5 text-sm text-ink">
              <svg className="mt-0.5 shrink-0 text-overdue" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              <span>{onb.erroMsg}</span>
            </div>
            <form action={ehRecusa ? reenviar : retomar} className="shrink-0">
              <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-strong">
                {ehRecusa ? "Reenviar assinatura" : "Retomar"}
              </button>
            </form>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          {/* Dados do contrato */}
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-display text-[15px] font-semibold text-ink">Contrato</h2>
            <dl className="space-y-2 text-[13.5px]">
              <Linha rotulo="Honorário mensal" valor={formatBRL(Number(onb.honorarios))} />
              <Linha rotulo="Dia de vencimento" valor={String(onb.diaVencimento)} />
              <Linha rotulo="Local / data" valor={`${onb.local} · ${onb.dataAssinatura}`} />
              <Linha rotulo="Cliente Omie" valor={onb.codigoClienteOmie ?? "—"} />
              <Linha rotulo="Contrato Omie" valor={onb.nCodContratoOmie ?? "—"} />
            </dl>
          </div>

          {/* Cliente */}
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h2 className="mb-3 font-display text-[15px] font-semibold text-ink">Cliente</h2>
            <dl className="space-y-2 text-[13.5px]">
              <Linha rotulo="CNPJ" valor={onb.cnpj} />
              <Linha rotulo="Representante" valor={onb.rep} />
              <Linha rotulo="E-mail" valor={onb.email} />
              <Linha rotulo="Telefone" valor={`(${onb.telefoneDdd}) ${onb.telefoneNumero}`} />
              <Linha
                rotulo="Endereço"
                valor={`${onb.logradouro}, ${onb.numeroEnd} — ${onb.bairro}, ${onb.cidade}/${onb.uf}`}
              />
            </dl>
          </div>
        </div>

        {/* Documentos */}
        <div className="mt-5 flex flex-wrap gap-3">
          {onb.pdfContratoKey && (
            <a
              href={storage.getUrl(onb.pdfContratoKey)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink shadow-sm transition hover:bg-canvas"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 2v6h6M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              Contrato (não assinado)
            </a>
          )}
          {onb.pdfAssinadoKey && (
            <a
              href={storage.getUrl(onb.pdfAssinadoKey)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-received/30 bg-received/5 px-4 py-2 text-sm font-semibold text-received shadow-sm transition hover:bg-received/10"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 11 3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              Contrato assinado
            </a>
          )}
        </div>

        {/* Migração contábil */}
        {envio && (
          <div className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-[15px] font-semibold text-ink">
                  Migração contábil
                </h2>
                <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE_CLS[envio.tone]}`}>
                  {envio.label}
                </span>
              </div>
              {podeReenviar(onb.migracaoStatus) && (
                <form action={reenviarDocumentos}>
                  <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-strong">
                    Reenviar documentos
                  </button>
                </form>
              )}
            </div>
            {onb.migracaoErro && (
              <p className="mt-2 text-sm text-ink first-letter:uppercase">{onb.migracaoErro}</p>
            )}
            {onb.migracaoStatus === ENVIO.incerto && (
              <p className="mt-1 text-[13px] text-muted">
                Confira no WhatsApp antes de reenviar: o cliente pode receber de novo.
              </p>
            )}
            {onb.migracaoStatus === ENVIO.pendente && (
              <p className="mt-2 text-[13px] text-muted">
                Os documentos saem depois que o contrato segue para assinatura.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-3">
              {[
                { chave: onb.pdfTermoKey, nome: "Termo de Transferência" },
                { chave: onb.pdfNotificacaoKey, nome: "Notificação de Encerramento" },
              ].map(
                ({ chave, nome }) =>
                  chave && (
                    <a
                      key={nome}
                      href={storage.getUrl(chave)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink shadow-sm transition hover:bg-canvas"
                    >
                      {nome}
                    </a>
                  )
              )}
            </div>
          </div>
        )}

        {/* Timeline */}
        {onb.eventos.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-3 font-display text-[16px] font-semibold text-ink">
              Histórico
            </h2>
            <div className="overflow-hidden rounded-[16px] border border-line bg-surface shadow-card">
              <ul className="divide-y divide-line">
                {onb.eventos.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 px-5 py-3 text-[13px]">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        ehErro(ev.tipo) || ev.tipo === "migracao_erro"
                          ? "bg-overdue"
                          : ev.tipo === EST.concluido
                            ? "bg-received"
                            : "bg-brand"
                      }`}
                    />
                    <span className="w-[130px] shrink-0 text-muted tnum">{dataHora(ev.criadoEm)}</span>
                    <span className="text-ink/90">{ev.mensagem ?? ev.tipo}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted">{rotulo}</dt>
      <dd className="text-right font-medium text-ink">{valor}</dd>
    </div>
  );
}
