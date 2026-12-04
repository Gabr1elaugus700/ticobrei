import { formatBRL } from "@/lib/format";

export type ReceberHeroProps = {
  temErro: boolean;
  totalReceber: number;
  countReceber: number;
  buckets: { prazo: number; soon: number; overdue: number };
  atualizadoEm: string; // ex.: "09:14"
  mesLabel: string; // ex.: "dezembro"
  enviadoMes: number;
  cobrancasMes: number;
  entreguePct: number | null;
  aguardando: number;
};

function Cifra({ valor, className }: { valor: number; className?: string }) {
  const [reais, cents] = formatBRL(valor).split(",");
  return (
    <span className={className}>
      {reais}
      <span className="text-white/55">,{cents}</span>
    </span>
  );
}

export function ReceberHero(p: ReceberHeroProps) {
  const total = p.totalReceber || 1; // evita divisão por zero
  const w = (v: number) => `${Math.max(0, (v / total) * 100)}%`;
  const temValor = !p.temErro && p.totalReceber > 0;

  return (
    <section
      className="relative overflow-hidden rounded-[22px] text-white shadow-[0_2px_4px_rgba(10,11,30,.25),0_24px_60px_-24px_rgba(44,32,170,.55)]"
      style={{
        backgroundImage:
          "radial-gradient(120% 140% at 88% -10%, rgba(255,158,109,.42) 0%, rgba(255,158,109,0) 42%)," +
          "radial-gradient(90% 120% at 78% 0%, rgba(123,92,255,.5) 0%, rgba(123,92,255,0) 48%)," +
          "linear-gradient(118deg,#14162A 0%,#1B1C40 52%,#2A2275 100%)",
      }}
    >
      <div className="grid gap-y-8 p-7 sm:p-9 lg:grid-cols-[1.55fr_1fr] lg:gap-x-10">
        {/* A receber em aberto */}
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13px] font-medium text-white/70">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FFB38A]" />A receber em aberto
          </p>

          {temValor ? (
            <>
              <Cifra
                valor={p.totalReceber}
                className="mt-3 block font-display text-[clamp(2.4rem,6vw,3.4rem)] font-semibold leading-none tracking-[-0.03em] tnum"
              />
              <p className="mt-3 text-[13px] text-white/60">
                {p.countReceber} {p.countReceber === 1 ? "título" : "títulos"} em aberto · atualizado às {p.atualizadoEm}
              </p>

              <div className="mt-7">
                <div className="flex h-2.5 w-full gap-[3px] overflow-hidden rounded-full bg-white/10">
                  <div className="meter-seg h-full rounded-l-full" style={{ width: w(p.buckets.prazo), background: "#B9B2FF" }} />
                  <div className="meter-seg h-full" style={{ width: w(p.buckets.soon), backgroundImage: "linear-gradient(90deg,#FF9E6D,#FFB38A)" }} />
                  <div className="meter-seg h-full rounded-r-full" style={{ width: w(p.buckets.overdue), background: "#FF7D8E" }} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3">
                  <Legenda cor="#B9B2FF" rotulo="No prazo" valor={p.buckets.prazo} />
                  <Legenda cor="#FF9E6D" rotulo="Vence em ≤3 dias" valor={p.buckets.soon} />
                  <Legenda cor="#FF7D8E" rotulo="Vencido" valor={p.buckets.overdue} />
                </dl>
              </div>
            </>
          ) : (
            <div className="mt-3">
              <p className="font-display text-[clamp(2rem,5vw,2.6rem)] font-semibold leading-none tracking-[-0.02em] text-white/85">
                {p.temErro ? "Recebíveis indisponíveis" : "Nada a receber"}
              </p>
              <p className="mt-3 max-w-sm text-[13px] text-white/60">
                {p.temErro
                  ? "Não consegui ler os títulos da Omie agora. Confira as credenciais em Configuração e tente sincronizar."
                  : "Nenhum título em aberto na Omie neste momento."}
              </p>
            </div>
          )}
        </div>

        {/* Enviado no mês */}
        <div className="relative lg:pl-10">
          <span className="absolute left-0 top-0 hidden h-full w-px bg-gradient-to-b from-transparent via-white/15 to-transparent lg:block" />
          <div className="mb-5 h-px w-full bg-white/10 lg:hidden" />
          <p className="text-[13px] font-medium text-white/70">Enviado em {p.mesLabel}</p>
          <Cifra
            valor={p.enviadoMes}
            className="mt-3 block font-display text-[2rem] font-semibold leading-none tracking-[-0.02em] tnum"
          />
          <p className="mt-2 text-[13px] text-white/60">
            {p.cobrancasMes} {p.cobrancasMes === 1 ? "cobrança" : "cobranças"} no WhatsApp
          </p>

          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-white/[0.07] px-3.5 py-3">
              <span className="flex items-center gap-2 text-[13px] text-white/80">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="m5 13 4 4L19 7" stroke="#6BE3B4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Entregues
              </span>
              <span className="font-display text-[15px] font-semibold tnum">
                {p.entreguePct == null ? "—" : `${p.entreguePct}%`}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/[0.07] px-3.5 py-3">
              <span className="flex items-center gap-2 text-[13px] text-white/80">
                <span className="h-2 w-2 rounded-full bg-[#FF9E6D]" />
                Aguardando confirmação
              </span>
              <span className="font-display text-[15px] font-semibold tnum">{p.aguardando}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Legenda({ cor, rotulo, valor }: { cor: string; rotulo: string; valor: number }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[12px] text-white/60">
        <span className="h-2 w-2 rounded-full" style={{ background: cor }} />
        {rotulo}
      </dt>
      <dd className="mt-1 font-display text-[15px] font-medium tnum">{formatBRL(valor)}</dd>
    </div>
  );
}
