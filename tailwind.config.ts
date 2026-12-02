import type { Config } from "tailwindcss";

/**
 * Paleta "Tico" (TicoBrei).
 * Verde Tico  #16A34A  primária / ações
 * Verde vivo  #22C55E  sucesso / enviado
 * Verde fundo #15803D  hover / estados fortes
 * Menta       #DCFCE7  fundos suaves
 * Verde tinta #0B2E20  texto / dark
 * Pele        #F3C49B  destaque / avisos
 */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        tico: {
          DEFAULT: "#16A34A",
          vivo: "#22C55E",
          fundo: "#15803D",
          menta: "#DCFCE7",
          tinta: "#0B2E20",
          pele: "#F3C49B",
        },
        brand: {
          primary: "#16A34A",
          success: "#22C55E",
          strong: "#15803D",
          soft: "#DCFCE7",
          ink: "#0B2E20",
          accent: "#F3C49B",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
