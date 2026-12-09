// Cliente HTTP para APIs científicas: tiempo límite, reintentos en 429/5xx,
// espaciado mínimo por host (sus límites de uso) y User-Agent identificado.

export class LiteratureError extends Error {
  constructor(message: string, readonly source: string) {
    super(message);
  }
}

export interface HttpDeps {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  userAgent: string;
}

export function createThrottledJson(deps: HttpDeps, source: string, minIntervalMs: number, timeoutMs = 15_000) {
  const doFetch = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  let next = 0;
  let chain: Promise<unknown> = Promise.resolve();

  /** Las llamadas a una misma fuente se encadenan para respetar su ritmo. */
  return function getJson<T>(url: string): Promise<T> {
    const run = async (): Promise<T> => {
      for (let attempt = 0; ; attempt++) {
        const wait = next - now();
        if (wait > 0) await sleep(wait);
        next = now() + minIntervalMs;
        let res: Response;
        try {
          res = await doFetch(url, { headers: { Accept: "application/json", "User-Agent": deps.userAgent }, signal: AbortSignal.timeout(timeoutMs) });
        } catch {
          if (attempt < 2) {
            await sleep(1000 * 2 ** attempt);
            continue;
          }
          throw new LiteratureError(`${source} did not respond`, source);
        }
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        if (res.status === 404) throw new LiteratureError(`${source}: not found`, source);
        if (!res.ok) throw new LiteratureError(`${source} error (${res.status})`, source);
        try {
          return (await res.json()) as T;
        } catch {
          throw new LiteratureError(`${source} returned invalid JSON`, source);
        }
      }
    };
    const p = chain.then(run, run);
    chain = p.catch(() => undefined);
    return p;
  };
}

export const qs = (params: Record<string, string | number | undefined | null>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
