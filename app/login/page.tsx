import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { auth, signIn } from "@/auth";

const campo =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/12";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");

  const { erro } = await searchParams;

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: formData.get("email"),
        senha: formData.get("senha"),
        redirectTo: "/",
      });
    } catch (e) {
      if (e instanceof AuthError) redirect("/login?erro=1");
      throw e;
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <span
            className="mb-4 grid h-12 w-12 place-items-center rounded-[13px] shadow-sm"
            style={{
              background:
                "linear-gradient(135deg,#2A2275,#4B3BEB 55%,#FF9E6D 140%)",
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M3 15h18" stroke="white" strokeWidth="2" strokeLinecap="round" />
              <path d="M6.5 15a5.5 5.5 0 0 1 11 0" fill="rgba(255,255,255,.95)" />
            </svg>
          </span>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">
            Entrar na Orien
          </h1>
          <p className="mt-1 text-sm text-muted">Portal de cobrança por WhatsApp</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-7 shadow-card">
          {erro && (
            <p className="mb-4 rounded-lg border border-overdue/20 bg-overdue/5 px-3 py-2 text-sm font-medium text-overdue">
              E-mail ou senha inválidos.
            </p>
          )}

          <form action={login} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-semibold text-ink">
                E-mail
              </label>
              <input id="email" name="email" type="email" autoComplete="email" required className={campo} />
            </div>
            <div>
              <label htmlFor="senha" className="mb-1.5 block text-[13px] font-semibold text-ink">
                Senha
              </label>
              <input id="senha" name="senha" type="password" autoComplete="current-password" required className={campo} />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-brand py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
            >
              Entrar
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
