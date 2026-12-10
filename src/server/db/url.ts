/**
 * URL de conexión: DATABASE_URL o, en Netlify, NETLIFY_DB_URL (Netlify
 * Database la inyecta sola). Si pasa por un pooler (PgBouncer), Prisma
 * necesita pgbouncer=true para no usar sentencias preparadas.
 */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  const raw = env.DATABASE_URL || env.NETLIFY_DB_URL;
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    // Netlify Database puede pasar por un pooler en modo transacción: sin
    // sentencias preparadas se evita el error "prepared statement already exists".
    const pooled = u.hostname.includes("-pooler") || (!env.DATABASE_URL && !!env.NETLIFY_DB_URL);
    if (pooled && !u.searchParams.has("pgbouncer")) u.searchParams.set("pgbouncer", "true");
    return u.toString();
  } catch {
    return raw;
  }
}
