import type { Instrumentation } from "next";

/** Registra os erros do portal no log. Usa a rota, não a URL: ela pode ter token. */
export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { log } = await import("./lib/log");
  log.error({ err, metodo: request.method, rota: context.routePath }, "erro no portal");
};
