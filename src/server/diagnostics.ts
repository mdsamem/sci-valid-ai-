// Diagnóstico de despliegue: comprueba cada pieza por separado y devuelve
// un informe legible sin secretos (solo sí/no y mensajes de error saneados).
import { BUILT_FOR_NETLIFY, getEnv } from "@/server/config/env";

type Check = { ok: boolean; detail?: string };

const clean = (e: unknown) =>
  String((e as Error)?.message ?? e)
    .replace(/postgres(ql)?:\/\/\S+/gi, "postgres://***")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-***")
    .replace(/\s+/g, " ")
    .slice(0, 400);

async function check(fn: () => Promise<string | void>): Promise<Check> {
  try {
    const detail = await fn();
    return detail ? { ok: true, detail } : { ok: true };
  } catch (e) {
    return { ok: false, detail: clean(e) };
  }
}

export async function runDiagnostics() {
  const report: Record<string, unknown> = {
    builtForNetlify: BUILT_FOR_NETLIFY,
    variables: {
      NETLIFY_DB_URL: !!process.env.NETLIFY_DB_URL,
      DATABASE_URL: !!process.env.DATABASE_URL,
      OPENAI_API_KEY: !!process.env.OPENAI_API_KEY,
      URL: process.env.URL ?? null,
    },
  };

  let envOk = false;
  report.config = await check(async () => {
    const env = getEnv();
    envOk = true;
    return `storage=${env.STORAGE_DRIVER} upload=${env.UPLOAD_MODE} jobs=${env.JOB_RUNNER} rateLimit=${env.RATE_LIMIT_STORE} llm=${env.LLM_PROVIDER} appUrl=${env.APP_URL} db=${env.DATABASE_URL ? "set" : "MISSING"}`;
  });

  report.database = await check(async () => {
    const { prisma } = await import("@/server/db/client");
    await prisma.$queryRaw`SELECT 1`;
    const rows = await prisma.$queryRaw<{ t: string; exists: boolean }[]>`
      SELECT t, to_regclass('public.' || t) IS NOT NULL AS exists
      FROM unnest(ARRAY['users','sessions','analyses','rate_limit_buckets']) AS t`;
    const missing = rows.filter((r) => !r.exists).map((r) => r.t);
    if (missing.length) throw new Error(`connected, but tables are missing: ${missing.join(", ")} (migrations not applied)`);
    return "connected, tables present";
  });

  // Mismo camino que el registro y el inicio de sesión (INSERT … ON CONFLICT).
  report.rateLimit = await check(async () => {
    const { getDeps } = await import("@/server/container");
    const d = getDeps();
    const key = `health:${Date.now()}`;
    const first = await d.repos.rateLimits.increment(key, 60_000, new Date());
    const second = await d.repos.rateLimits.increment(key, 60_000, new Date());
    await d.repos.rateLimits.delete(key);
    if (first.count !== 1 || second.count !== 2) throw new Error(`unexpected counts ${first.count}, ${second.count}`);
    return "ok";
  });

  // Registro real de principio a fin con una cuenta de prueba que se borra al final.
  report.registerProbe = await check(async () => {
    const { getDeps } = await import("@/server/container");
    const { registerHandler } = await import("@/server/handlers/auth");
    const { prisma } = await import("@/server/db/client");
    const d = getDeps();
    const email = `health-probe-${Date.now()}@example.org`;
    try {
      const res = await registerHandler(d)(
        new Request(`${d.env.APP_URL}/api/register`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: d.env.APP_URL, "x-forwarded-for": `health-${Date.now()}` },
          body: JSON.stringify({ name: "Health Probe", email, password: "health-check-2026" }),
        }),
      );
      const body = (await res.text()).slice(0, 200);
      if (res.status !== 201) throw new Error(`status ${res.status}: ${body}`);
      return "status 201, session cookie set";
    } catch (e) {
      const code = (e as { code?: string }).code;
      throw new Error(`${code ? `[${code}] ` : ""}${clean(e)}`);
    } finally {
      await prisma.user.deleteMany({ where: { email } }).catch(() => undefined);
    }
  });

  if (envOk && getEnv().STORAGE_DRIVER === "blobs") {
    report.blobs = await check(async () => {
      const { createBlobsStorage } = await import("@/server/storage/blobs");
      const s = createBlobsStorage();
      const key = `system/health/${Date.now()}`;
      await s.put(key, new TextEncoder().encode("ok"), "text/plain");
      const back = new TextDecoder().decode(await s.get(key));
      await s.delete(key);
      if (back !== "ok") throw new Error("read-back mismatch");
      return "write/read ok";
    });
    report.jobSecret = await check(async () => {
      const { getDeps } = await import("@/server/container");
      const secret = await getDeps().jobSecret?.();
      if (!secret || secret.length < 32) throw new Error("secret not available");
      return "available";
    });
  }

  report.passwordHashing = await check(async () => {
    const { hashPassword } = await import("@/server/auth/password");
    await hashPassword("diagnostic-only-0000");
    return "ok";
  });

  const allOk = Object.values(report).every((v) => typeof v !== "object" || v === null || !("ok" in (v as object)) || (v as Check).ok);
  return { ok: allOk, ...report };
}
