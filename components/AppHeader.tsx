import Link from "next/link";
import { sair } from "@/app/actions/auth";
import { WhatsappStatus } from "@/components/WhatsappStatus";

type Active = "boletos" | "historico" | "onboarding" | "config" | "admin";

export function AppHeader({
  tenantNome,
  email,
  role,
  active,
}: {
  tenantNome: string;
  email?: string | null;
  role?: string;
  active: Active;
}) {
  const podeConfig = role === "admin_escritorio" || role === "super_admin";
  const ehSuperAdmin = role === "super_admin";

  const links: { href: string; label: string; key: Active }[] = [
    { href: "/", label: "Boletos", key: "boletos" },
    { href: "/lotes", label: "Histórico", key: "historico" },
    { href: "/onboarding", label: "Contratos", key: "onboarding" },
    ...(podeConfig
      ? [{ href: "/config", label: "Config", key: "config" as Active }]
      : []),
    ...(ehSuperAdmin
      ? [{ href: "/admin", label: "Admin", key: "admin" as Active }]
      : []),
  ];

  const sigla = tenantNome.trim().slice(0, 2).toUpperCase() || "OR";

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Orien, início">
            <span
              className="grid h-8 w-8 place-items-center rounded-[10px] shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg,#2A2275,#4B3BEB 55%,#FF9E6D 140%)",
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 15h18" stroke="white" strokeWidth="2" strokeLinecap="round" />
                <path d="M6.5 15a5.5 5.5 0 0 1 11 0" fill="rgba(255,255,255,.95)" />
              </svg>
            </span>
            <span className="font-display text-[19px] font-semibold tracking-[-0.02em] text-ink">
              Orien
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <Link
                key={l.key}
                href={l.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active === l.key
                    ? "bg-brand-soft text-brand-strong"
                    : "text-muted hover:bg-canvas hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <WhatsappStatus />
          <div className="hidden text-right sm:block">
            <p className="text-[13px] font-semibold leading-tight text-ink">
              {tenantNome}
            </p>
            {email && (
              <p className="text-[11px] leading-tight text-muted">{email}</p>
            )}
          </div>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[13px] font-semibold text-white">
            {sigla}
          </span>
          <form action={sair}>
            <button className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink transition hover:bg-canvas">
              Sair
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
