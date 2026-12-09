// Limitador de ventana fija detrás de una interfaz asíncrona.
// - memory: un solo servidor (`next start`). Cada instancia cuenta por su cuenta.
// - store:  almacén compartido (tabla rate_limit_buckets en PostgreSQL).
//   Necesario en serverless (Netlify), donde cada petición puede caer en
//   una instancia distinta y un contador en memoria no limitaría nada.

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

export interface RateLimiter {
  /** Consume 1 intento. Devuelve ok=false y segundos de espera si se excede. */
  hit(key: string): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
}

/** Contador atómico compartido. Implementaciones: memoria (pruebas) y Prisma. */
export interface RateLimitStore {
  /** Incrementa y devuelve el contador de la ventana vigente (abre una nueva si caducó). */
  increment(key: string, windowMs: number, now: Date): Promise<{ count: number; resetAt: Date }>;
  delete(key: string): Promise<void>;
}

const verdict = (count: number, limit: number, resetAt: number, t: number): RateLimitResult =>
  count > limit ? { ok: false, retryAfterSec: Math.max(1, Math.ceil((resetAt - t) / 1000)) } : { ok: true };

export function createStoreRateLimiter(store: RateLimitStore, name: string, limit: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  const k = (key: string) => `${name}:${key}`;
  return {
    async hit(key) {
      const t = now();
      const { count, resetAt } = await store.increment(k(key), windowMs, new Date(t));
      return verdict(count, limit, resetAt.getTime(), t);
    },
    reset: (key) => store.delete(k(key)),
  };
}

export function createMemoryRateLimitStore(): RateLimitStore {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    async increment(key, windowMs, nowDate) {
      const t = nowDate.getTime();
      if (buckets.size > 10_000) for (const [bk, b] of buckets) if (b.resetAt <= t) buckets.delete(bk);
      let b = buckets.get(key);
      if (!b || b.resetAt <= t) buckets.set(key, (b = { count: 0, resetAt: t + windowMs }));
      b.count++;
      return { count: b.count, resetAt: new Date(b.resetAt) };
    },
    async delete(key) {
      buckets.delete(key);
    },
  };
}

export function createMemoryRateLimiter(limit: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  return createStoreRateLimiter(createMemoryRateLimitStore(), "m", limit, windowMs, now);
}
