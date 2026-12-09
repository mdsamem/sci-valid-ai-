/** Solo rutas internas: evita redirecciones abiertas (?next=https://evil.example). */
export function safeNextPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || raw.includes("\n")) return fallback;
  if (raw.startsWith("/login") || raw.startsWith("/register") || raw.startsWith("/api/")) return fallback;
  return raw;
}
