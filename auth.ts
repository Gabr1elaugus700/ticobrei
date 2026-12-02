import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const loginSchema = z.object({
  email: z.string().email(),
  senha: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "E-mail", type: "email" },
        senha: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, senha } = parsed.data;
        const user = await prisma.user.findUnique({
          where: { email },
          include: { tenant: true },
        });
        if (!user) return null;

        const ok = await bcrypt.compare(senha, user.senhaHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.nome ?? user.email,
          tenantId: user.tenantId,
          tenantSlug: user.tenant.slug,
          role: user.role,
        } as unknown as { id: string; email: string; name: string };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as Record<string, unknown>;
        const tk = token as unknown as Record<string, unknown>;
        tk.tenantId = u.tenantId;
        tk.tenantSlug = u.tenantSlug;
        tk.role = u.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const t = token as unknown as Record<string, unknown>;
        const su = session.user as unknown as Record<string, unknown>;
        su.id = token.sub;
        su.tenantId = t.tenantId;
        su.tenantSlug = t.tenantSlug;
        su.role = t.role;
      }
      return session;
    },
  },
});
