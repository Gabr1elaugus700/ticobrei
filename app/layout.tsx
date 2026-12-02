import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TicoBrei — Portal de Boletos",
  description: "Revise, selecione e dispare boletos e PIX no WhatsApp.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
