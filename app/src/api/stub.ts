/** Placeholder used until a domain is implemented: every method rejects with a clear message. */
export function notImplemented<T extends object>(domain: string): T {
  return new Proxy({} as T, {
    get: (_t, prop) => async () => { throw new Error(`${domain}.${String(prop)} pas encore disponible`); },
  });
}
