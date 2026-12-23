"use server";

import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { encrypt } from "@/lib/crypto";

const schema = z.object({
  nome: z.string().min(1),
  slug: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, "Slug: use só letras minúsculas, números e hífen."),
  omieAppKey: z.string().min(1),
  omieAppSecret: z.string().min(1),
  evolutionBaseUrl: z.string().min(1),
  evolutionApiKey: z.string().min(1),
  mensagemTemplate: z.string().min(1),
  corPrimaria: z.string().min(1),
  whatsappAdmin: z.string().optional(),
  adminEmail: z.string().email(),
  adminSenha: z.string().min(6, "A senha precisa ter ao menos 6 caracteres."),
});

async function ehSuperAdmin(): Promise<boolean> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  return !!session?.user && role === "super_admin";
}

/**
 * Cria um novo escritório (tenant) + seu primeiro usuário admin.
 * Assinatura de useActionState: devolve a mensagem de erro, ou redireciona
 * em caso de sucesso.
 */
export async function criarTenant(
  _prev: string | null,
  formData: FormData
): Promise<string | null> {
  try {
    if (!(await ehSuperAdmin())) {
      return "Acesso restrito ao super-admin.";
    }

    const d = schema.parse(Object.fromEntries(formData.entries()));

    const slugEmUso = await prisma.tenant.findUnique({
      where: { slug: d.slug },
    });
    if (slugEmUso) return `Já existe um escritório com o slug "${d.slug}".`;

    const instanciaEmUso = await prisma.tenant.findFirst({
      where: { evolutionInstance: d.slug },
    });
    if (instanciaEmUso) {
      return `A instância "${d.slug}" já é usada por outro escritório.`;
    }

    const emailEmUso = await prisma.user.findUnique({
      where: { email: d.adminEmail },
    });
    if (emailEmUso) return `O e-mail ${d.adminEmail} já está em uso.`;

    await prisma.tenant.create({
      data: {
        nome: d.nome,
        slug: d.slug,
        omieAppKey: encrypt(d.omieAppKey),
        omieAppSecret: encrypt(d.omieAppSecret),
        evolutionBaseUrl: d.evolutionBaseUrl,
        evolutionInstance: d.slug, // padrão: nome do escritório
        evolutionApiKey: encrypt(d.evolutionApiKey),
        mensagemTemplate: d.mensagemTemplate,
        corPrimaria: d.corPrimaria,
        whatsappAdmin: d.whatsappAdmin?.trim() || null,
        users: {
          create: {
            email: d.adminEmail,
            nome: "Admin",
            senhaHash: await bcrypt.hash(d.adminSenha, 10),
            role: "admin_escritorio",
          },
        },
      },
    });
  } catch (e) {
    if (e instanceof ZodError) {
      return e.issues[0]?.message ?? "Dados inválidos.";
    }
    return e instanceof Error ? e.message : "Erro desconhecido.";
  }

  // Fora do try: o redirect lança NEXT_REDIRECT e não deve ser capturado.
  redirect("/admin");
}
