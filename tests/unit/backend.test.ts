// Backend de la Fase 4: handlers reales con repositorios en memoria,
// almacenamiento en disco temporal, inspección real de PDF y pipeline real.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createMemoryRateLimiter } from "@/server/auth/rate-limit";
import { createSession, SESSION_TTL_MS, validateSession } from "@/server/auth/session";
import { getEnv } from "@/server/config/env";
import { retryHandler, statusHandler, uploadHandler } from "@/server/handlers/analyses";
import { loginHandler, logoutHandler, registerHandler } from "@/server/handlers/auth";
import type { AppDeps } from "@/server/handlers/deps";
import { extractPdfText } from "@/server/pdf/extract";
import { inspectPdf } from "@/server/pdf/inspect";
import { runAnalysis } from "@/server/pipeline/runAnalysis";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { safeNextPath } from "@/lib/safe-redirect";

const FIX = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures");
const pdf = (name: string) => new Uint8Array(readFileSync(path.join(FIX, name)));
const APP = "http://localhost:3000";

function makeDeps(): AppDeps & { queued: string[] } {
  const repos = createMemoryRepositories();
  const queued: string[] = [];
  return {
    queued,
    repos,
    env: getEnv({ NODE_ENV: "test", APP_URL: APP, MAX_PDF_SIZE_MB: "25", MAX_PDF_PAGES: "80" }),
    storage: createLocalStorage(mkdtempSync(path.join(tmpdir(), "scivalid-"))),
    jobs: { enqueue: (id) => void queued.push(id) },
    limiters: { login: createMemoryRateLimiter(5, 60_000), register: createMemoryRateLimiter(50, 60_000), upload: createMemoryRateLimiter(20, 60_000), lookup: createMemoryRateLimiter(60, 60_000) },
    inspectPdf,
    llmConnected: false,
  };
}

const pipe = (d: AppDeps) => ({ analyses: d.repos.analyses, storage: d.storage, extractText: extractPdfText, llmConnected: false });

const post = (url: string, body: unknown, cookie?: string, origin = APP) =>
  new Request(APP + url, {
    method: "POST",
    headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;

async function signUp(d: AppDeps, email = "ana@example.org") {
  const res = await registerHandler(d)(post("/api/register", { name: "Dra. Ana Ruiz", email, password: "patologia2026" }));
  expect(res.status).toBe(201);
  return cookieOf(res);
}

function uploadReq(bytes: Uint8Array, name: string, cookie: string, origin = APP) {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], name, { type: "application/pdf" }));
  return new Request(APP + "/api/papers/upload", { method: "POST", headers: { cookie, origin }, body: form });
}

describe("contraseñas y sesiones", () => {
  it("scrypt verifica la correcta y rechaza la incorrecta", async () => {
    const h = await hashPassword("patologia2026");
    expect(h.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(await verifyPassword("patologia2026", h)).toBe(true);
    expect(await verifyPassword("patologia2027", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });

  it("la sesión caduca y se renueva cuando quedan menos de 15 días", async () => {
    const repos = createMemoryRepositories();
    const user = await repos.users.create({ name: "A", email: "a@b.co", passwordHash: "x", institution: null });
    let now = new Date("2026-01-01T00:00:00Z");
    const deps = { sessions: repos.sessions, users: repos.users, now: () => now };
    const { token } = await createSession(deps, user.id, null);
    expect((await validateSession(deps, token))?.renewed).toBe(false);
    now = new Date(now.getTime() + 20 * 86_400_000);
    const renewed = await validateSession(deps, token);
    expect(renewed?.renewed).toBe(true);
    now = new Date(now.getTime() + SESSION_TTL_MS + 1);
    expect(await validateSession(deps, token)).toBeNull();
    expect(await validateSession(deps, "forged-token")).toBeNull();
  });

  it("safeNextPath bloquea redirecciones abiertas", () => {
    expect(safeNextPath("/library?x=1")).toBe("/library?x=1");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
  });
});

describe("API de autenticación", () => {
  it("el registro entrega al repositorio solo los campos de la tabla (nunca la contraseña en claro)", async () => {
    const d = makeDeps();
    const seen: Record<string, unknown>[] = [];
    const users = d.repos.users;
    d.repos = { ...d.repos, users: { ...users, create: (input) => (seen.push({ ...input }), users.create(input)) } };
    await signUp(d);
    expect(Object.keys(seen[0]!).sort()).toEqual(["email", "institution", "name", "passwordHash"]);
    expect(JSON.stringify(seen[0]).includes("patologia2026")).toBe(false);
  });

  it("registro → cookie httpOnly; email duplicado → 409; origen ajeno → 403", async () => {
    const d = makeDeps();
    const res = await registerHandler(d)(post("/api/register", { name: "Dra. Ana Ruiz", email: "Ana@Example.org", password: "patologia2026" }));
    expect(res.status).toBe(201);
    const set = res.headers.get("set-cookie")!;
    expect(set.includes("HttpOnly") && set.includes("SameSite=Lax")).toBe(true);
    expect((await d.repos.users.findByEmail("ana@example.org"))?.passwordHash?.startsWith("scrypt$")).toBe(true);
    const dup = await registerHandler(d)(post("/api/register", { name: "Otra", email: "ana@example.org", password: "patologia2026" }));
    expect(dup.status).toBe(409);
    const evil = await registerHandler(d)(post("/api/register", { name: "X Y", email: "x@y.co", password: "patologia2026" }, undefined, "https://evil.example"));
    expect(evil.status).toBe(403);
    const weak = await registerHandler(d)(post("/api/register", { name: "X Y", email: "x@y.co", password: "short" }));
    expect(weak.status).toBe(400);
  });

  it("login: error genérico, límite de intentos y logout invalida la sesión", async () => {
    const d = makeDeps();
    await signUp(d);
    const bad = await loginHandler(d)(post("/api/auth/login", { email: "ana@example.org", password: "wrongpass1" }));
    expect(bad.status).toBe(401);
    const unknown = await loginHandler(d)(post("/api/auth/login", { email: "nadie@example.org", password: "wrongpass1" }));
    expect((await unknown.json()).error).toBe((await bad.json()).error);

    const ok = await loginHandler(d)(post("/api/auth/login", { email: "ANA@example.org", password: "patologia2026" }));
    expect(ok.status).toBe(200);
    const cookie = cookieOf(ok);
    const st = await statusHandler(d)(new Request(APP + "/api/analyses/x/status", { headers: { cookie } }), "x");
    expect(st.status).toBe(404); // autenticado, análisis inexistente

    await logoutHandler(d)(post("/api/auth/logout", {}, cookie));
    const after = await statusHandler(d)(new Request(APP + "/api/analyses/x/status", { headers: { cookie } }), "x");
    expect(after.status).toBe(401);

    for (let i = 0; i < 5; i++) await loginHandler(d)(post("/api/auth/login", { email: "ana@example.org", password: "wrongpass1" }));
    const limited = await loginHandler(d)(post("/api/auth/login", { email: "ana@example.org", password: "patologia2026" }));
    expect(limited.status).toBe(429);
  });
});

describe("inspección de PDF (pdf.js real)", () => {
  const cases: [string, string][] = [
    ["js.pdf", "javascript"],
    ["js-objstream.pdf", "javascript"],
    ["attach.pdf", "embedded_files"],
    ["encrypted.pdf", "encrypted"],
    ["blank.pdf", "no_text"],
  ];
  for (const [file, reason] of cases) {
    it(`rechaza ${file} (${reason})`, async () => {
      expect(await inspectPdf(pdf(file), { maxPages: 80 })).toMatchObject({ ok: false, reason });
    });
  }
  it("acepta un PDF con texto y extrae páginas y título", async () => {
    expect(await inspectPdf(pdf("ok.pdf"), { maxPages: 80 })).toMatchObject({ ok: true, pageCount: 2, title: "Test paper" });
    expect(await inspectPdf(pdf("ok.pdf"), { maxPages: 1 })).toMatchObject({ ok: false, reason: "too_many_pages" });
  });
});

describe("subida → pipeline → estado", () => {
  it("flujo completo, aislamiento entre usuarios y duplicados", async () => {
    const d = makeDeps();
    const ana = await signUp(d, "ana@example.org");
    const beto = await signUp(d, "beto@example.org");

    expect((await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "paper.pdf", ""))).status).toBe(401);
    expect((await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "paper.pdf", ana, "https://evil.example"))).status).toBe(403);
    const js = await uploadHandler(d)(uploadReq(pdf("js.pdf"), "paper.pdf", ana));
    expect(js.status).toBe(400);
    expect((await js.json()).code).toBe("invalid_pdf");

    const res = await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "../../etc/passwd.pdf", ana));
    expect(res.status).toBe(202);
    const { analysisId, mode } = await res.json();
    expect(mode).toBe("DEMO"); // sin modelo conectado
    expect(d.queued).toEqual([analysisId]);

    const statusReq = (cookie: string) => statusHandler(d)(new Request(`${APP}/api/analyses/${analysisId}/status`, { headers: { cookie } }), analysisId);
    expect((await (await statusReq(ana)).json()).status).toBe("QUEUED");
    expect((await statusReq(beto)).status).toBe(404); // otro usuario: no existe para él

    await runAnalysis(analysisId, pipe(d));
    const done = await (await statusReq(ana)).json();
    expect(done.status).toBe("COMPLETED");
    expect(done.steps.map((s: { status: string }) => s.status)).toEqual(["DONE", "DONE", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "DONE"]);

    const full = await d.repos.analyses.findWithPaper(analysisId, (await d.repos.users.findByEmail("ana@example.org"))!.id);
    expect(full?.analysis.overallScore).toBeNull(); // nada evaluado ⇒ sin puntuación
    expect(full?.paper.file?.storageKey.startsWith("users/")).toBe(true);
    expect(full?.paper.file?.originalName.includes("/")).toBe(false);
    expect(await d.storage.get(full!.paper.file!.storageKey)).toEqual(pdf("ok.pdf"));

    const dup = await (await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "again.pdf", ana))).json();
    expect(dup).toEqual({ analysisId, mode: "DEMO", duplicate: true });
    const other = await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "paper.pdf", beto));
    expect(other.status).toBe(202); // el mismo archivo de otro usuario es independiente
  });

  it("un paso que falla deja el análisis FAILED con mensaje y es reanudable", async () => {
    const d = makeDeps();
    const ana = await signUp(d);
    const { analysisId } = await (await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "p.pdf", ana))).json();
    const boom = async () => {
      throw new Error("boom");
    };
    await runAnalysis(analysisId, { ...pipe(d), handlers: { DETECTING_BIAS: boom } });
    const st = (await d.repos.analyses.systemGet(analysisId))!;
    expect(st.analysis.status).toBe("FAILED");
    expect(st.steps.find((s) => s.key === "DETECTING_BIAS")?.status).toBe("FAILED");
    await d.repos.analyses.systemSetStep(analysisId, "DETECTING_BIAS", { status: "PENDING" });
    await runAnalysis(analysisId, pipe(d));
    expect((await d.repos.analyses.systemGet(analysisId))!.analysis.status).toBe("COMPLETED");
  });
});

describe("almacenamiento local", () => {
  it("bloquea path traversal y no sobrescribe", async () => {
    const s = createLocalStorage(mkdtempSync(path.join(tmpdir(), "scivalid-")));
    let threw = false;
    try {
      await s.put("../escape.pdf", new Uint8Array([1]), "application/pdf");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
    await s.put("users/u/a.pdf", new Uint8Array([1]), "application/pdf");
    threw = false;
    try {
      await s.put("users/u/a.pdf", new Uint8Array([2]), "application/pdf");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });
});

describe("reanudar un análisis fallido", () => {
  it("POST /retry reencola solo análisis FAILED del propio usuario; re-subir el PDF también lo reanuda", async () => {
    
    const d = makeDeps();
    const cookie = await signUp(d);
    const up = await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "ok.pdf", cookie));
    const { analysisId } = (await up.json()) as { analysisId: string };
    const retryReq = (c: string) => new Request(`${APP}/api/analyses/${analysisId}/retry`, { method: "POST", headers: { cookie: c, origin: APP } });

    expect((await retryHandler(d)(retryReq(cookie), analysisId)).status).toBe(409); // no ha fallado
    await d.repos.analyses.systemSetStatus(analysisId, "FAILED", { errorMessage: "key rejected" });
    const other = await signUp(d, "otro@example.org");
    expect((await retryHandler(d)(retryReq(other), analysisId)).status).toBe(404);

    d.queued.length = 0;
    expect((await retryHandler(d)(retryReq(cookie), analysisId)).status).toBe(202);
    expect(d.queued).toEqual([analysisId]);
    const st = await d.repos.analyses.findStatus(analysisId, (await d.repos.users.findByEmail("ana@example.org"))!.id);
    expect(st!.analysis.status).toBe("QUEUED");
    expect(st!.analysis.errorMessage).toBe(null);

    await d.repos.analyses.systemSetStatus(analysisId, "FAILED", { errorMessage: "x" });
    d.queued.length = 0;
    const again = await uploadHandler(d)(uploadReq(pdf("ok.pdf"), "ok.pdf", cookie));
    expect(((await again.json()) as { duplicate?: boolean }).duplicate).toBe(true);
    expect(d.queued).toEqual([analysisId]);
  });

  it("las claves pegadas con espacios o comillas se limpian", () => {
    expect(getEnv({ OPENAI_API_KEY: '  "sk-abc123"  ' }).OPENAI_API_KEY).toBe("sk-abc123");
  });
});
