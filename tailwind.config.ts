import type { Config } from "tailwindcss";

/**
 * Orien — sistema de design (estilo Stripe).
 * Índigo  #4B3BEB  marca / ações
 * Índigo+ #3A2DD0  hover / ênfase
 * Índigo° #ECEAFE  fundos suaves / rings
 * Tinta   #14162A  texto / superfícies escuras
 * Slate   #616A82  texto secundário
 * Linha   #E6E9F2  divisores / bordas
 * Verde   #0E9F6E  recebido / enviado (semântico)
 * Âmbar   #E8913A  vence em breve (semântico)
 * Rosa    #E0475B  vencido (semântico)
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F4F6FB",
        surface: "#FFFFFF",
        ink: "#14162A",
        muted: "#616A82",
        line: "#E6E9F2",
        received: "#0E9F6E",
        soon: "#E8913A",
        overdue: "#E0475B",
        brand: {
          DEFAULT: "#4B3BEB",
          primary: "#4B3BEB",
          strong: "#3A2DD0",
          soft: "#ECEAFE",
          ink: "#14162A",
          success: "#0E9F6E",
          accent: "#E8913A",
        },
        // Compatibilidade com telas ainda não migradas.
        tico: {
          DEFAULT: "#4B3BEB",
          vivo: "#0E9F6E",
          fundo: "#3A2DD0",
          menta: "#ECEAFE",
          tinta: "#14162A",
          pele: "#F6C98B",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 1px rgba(20,22,42,.04), 0 2px 6px rgba(20,22,42,.05), 0 12px 28px -18px rgba(20,22,42,.22)",
        bar: "0 -2px 4px rgba(20,22,42,.03), 0 18px 40px -16px rgba(20,22,42,.35)",
      },
    },
  },
  plugins: [],
};

export default config;
