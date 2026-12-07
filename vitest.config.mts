import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Resolve "@/..." para a raiz do projeto (mesmo alias do tsconfig).
const root = fileURLToPath(new URL(".", import.meta.url)).replace(/[\\/]$/, "");

export default defineConfig({
  resolve: { alias: { "@": root } },
  test: { include: ["lib/**/*.test.ts"] },
});
