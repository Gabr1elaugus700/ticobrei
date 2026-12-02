import Link from "next/link";
import { sair } from "@/app/actions/auth";

type Active = "boletos" | "historico" | "config" | "admin";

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
    ...(podeConfig
      ? [{ href: "/config", label: "Config", key: "config" as Active }]
      : []),
    ...(ehSuperAdmin
      ? [{ href: "/admin", label: "Admin", key: "admin" as Active }]
      : []),
  ];

  return (
    <header className="flex items-center justify-between border-b border-brand-soft bg-white px-6 py-4">
      <div className="flex items-center gap-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-primary font-bold text-white">
            T
          </div>
          <p className="font-semibold text-brand-ink">{tenantNome}</p>
        </div>
        <nav className="flex items-center gap-1">
          {links.map((l) => (
            <Link
              key={l.key}
              href={l.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                active === l.key
                  ? "bg-brand-soft text-brand-strong"
                  : "text-brand-ink/70 hover:bg-brand-soft/40"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="flex items-center gap-4">
        <span className="hidden text-sm text-brand-ink/70 sm:inline">
          {email}
        </span>
        <form action={sair}>
          <button className="rounded-lg border border-brand-soft px-3 py-1.5 text-sm font-medium text-brand-ink transition hover:bg-brand-soft/50">
            Sair
          </button>
        </form>
      </div>
    </header>
  );
}
