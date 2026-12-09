// Utilidades HTTP con Request/Response estándar (sin dependencias de Next),
// para que los handlers se puedan probar directamente en Node.
import type { ApiErrorBody } from "@/types/api";

export const json = <T>(body: T, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...init.headers },
  });

export const apiError = (status: number, error: string, code: ApiErrorBody["code"], headers?: HeadersInit) =>
  json<ApiErrorBody>({ error, code }, { status, headers });

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export function serializeCookie(name: string, value: string, opts: { expires?: Date; maxAge?: number; secure: boolean }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (opts.secure) parts.push("Secure");
  if (opts.expires) parts.push(`Expires=${opts.expires.toUTCString()}`);
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  return parts.join("; ");
}

/**
 * Defensa CSRF para peticiones con cookie que cambian estado: el Origin
 * (o, si falta, el Referer) debe ser el de la propia app. SameSite=Lax ya
 * bloquea la mayoría; esto cubre navegadores y casos límite restantes.
 */
export function isSameOrigin(req: Request, appUrl: string): boolean {
  const allowed = new Set([new URL(appUrl).origin, new URL(req.url).origin]);
  const origin = req.headers.get("origin");
  if (origin) return allowed.has(origin);
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return allowed.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  return false;
}

export const clientIp = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
