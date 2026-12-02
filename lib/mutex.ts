/**
 * Mutex assíncrono por chave (em memória, por processo).
 * Serializa execuções que compartilham a mesma chave; chaves diferentes
 * rodam em paralelo. Usado para não enviar em paralelo na mesma instância
 * da Evolution (anti-bloqueio), enquanto instâncias distintas seguem juntas.
 *
 * Observação: vale por processo do worker. Com múltiplos workers, a
 * serialização precisaria de um lock no banco (advisory lock) — fica para
 * quando houver mais de um processo de envio.
 */
const chains = new Map<string, Promise<unknown>>();

export function runExclusive<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const anterior = chains.get(key) ?? Promise.resolve();
  const resultado = anterior.then(
    () => fn(),
    () => fn()
  );
  chains.set(
    key,
    resultado.then(
      () => undefined,
      () => undefined
    )
  );
  return resultado;
}
