// Fase 10: piezas para desplegar en Netlify (serverless).
// - Rate limit con almacén compartido.
// - Token HMAC y Background Function con reserva (claim).
// - Runner que invoca la función de fondo.
// - Subida directa al bucket con URL firmada.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter, createMemoryRateLimitStore, createStoreRateLimiter } from "@/server/auth/rate-limit";
import { getEnv, jobFunctionUrl } from "@/server/config/env";
import { registerHandler } from "@/server/handlers/auth";
import type { AppDeps } from "@/server/handlers/deps";
import { completeHandler, presignHandler } from "@/server/handlers/direct-upload";
import { createBackgroundHandler, JOB_LEASE_MS } from "@/server/jobs/background";
import { signJobToken, verifyJobToken } from "@/server/jobs/token";
import { inspectPdf } from "@/server/pdf/inspect";
import { createNetlifyJobRunner } from "@/server/pipeline/jobRunner";
import { createMemoryRepositories } from "@/server/repositories/memory";
import { createLocalStorage } from "@/server/storage/local";
import { incomingStorageKey, type StorageProvider } from "@/server/storage/types";

const FIX = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures");
const pdf = (name: string) => new Uint8Array(readFileSync(path.join(FIX, name)));
const APP = "https://scivalid.example.org";
const SECRET = "s".repeat(40);

describe("rate limit con almacén compartido", () => {
  it("dos limitadores sobre el mismo almacén comparten la cuenta (dos instancias serverless)", async () => {
    const store = createMemoryRateLimitStore();
    let t = 0;
    const a = createStoreRateLimiter(store, "login", 3, 60_000, () => t);
    const b = createStoreRateLimiter(store, "login", 3, 60_000, () => t);
    expect((await a.hit("ip:1")).ok).toBe(true);
    expect((await b.hit("ip:1")).ok).toBe(true);
    expect((await a.hit("ip:1")).ok).toBe(true);
    t = 15_000;
    expect(await b.hit("ip:1")).toEqual({ ok: false, retryAfterSec: 45 });
    // Otro nombre (otro limitador) no comparte contador.
    expect((await createStoreRateLimiter(store, "upload", 3, 60_000, () => t).hit("ip:1")).ok).toBe(true);
    t = 60_000;
    expect((await a.hit("ip:1")).ok).toBe(true); // ventana nueva
    await a.reset("ip:1");
    expect((await b.hit("ip:1")).ok).toBe(true);
  });

  it("el limitador en memoria conserva el comportamiento anterior", async () => {
    const l = createMemoryRateLimiter(1, 1000, () => 0);
    expect((await l.hit("k")).ok).toBe(true);
    expect((await l.hit("k")).ok).toBe(false);
  });
});

describe("token de la función de fondo", () => {
  it("acepta el token correcto y rechaza manipulado, caducado o de otro análisis", () => {
    const ts = 1_800_000_000;
    const h = `${ts}.${signJobToken(SECRET, "abc12345", ts)}`;
    expect(verifyJobToken(SECRET, "abc12345", h, ts + 10)).toBe(true);
    expect(verifyJobToken(SECRET, "otro1234", h, ts)).toBe(false);
    expect(verifyJobToken(SECRET, "abc12345", h, ts + 301)).toBe(false);
    expect(verifyJobToken("t".repeat(40), "abc12345", h, ts)).toBe(false);
    expect(verifyJobToken(SECRET, "abc12345", `${ts}.zz`, ts)).toBe(false);
    expect(verifyJobToken(SECRET, "abc12345", null, ts)).toBe(false);
  });
});

describe("Netlify Background Function", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const req = (id: string, token?: string) =>
    new Request("https://x/.netlify/functions/run-analysis-background", {
      method: "POST",
      headers: token ? { "x-sci-job": token } : {},
      body: JSON.stringify({ analysisId: id }),
    });
  const tokenFor = (id: string) => {
    const ts = Math.floor(now.getTime() / 1000);
    return `${ts}.${signJobToken(SECRET, id, ts)}`;
  };

  async function setup() {
    const repos = createMemoryRepositories();
    const u = await repos.users.create({ name: "A", email: "a@b.co", passwordHash: "x", institution: null });
    const { analysisId } = await repos.analyses.createFromUpload({
      userId: u.id,
      paper: { title: "T", doi: null, pmid: null, studyType: "UNKNOWN", metadataProvenance: "PDF_TEXT" },
      file: { storageKey: "k", originalName: "a.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "x", pageCount: 1 },
      mode: "DEMO", modelProvider: null, modelName: null, pipelineVersion: "t", scoringVersion: "t", steps: [],
    });
    return { repos, analysisId };
  }

  it("reserva, ejecuta y libera; una segunda invocación simultánea se descarta", async () => {
    const { repos, analysisId } = await setup();
    const runs: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const handler = createBackgroundHandler(() => ({
      secret: SECRET,
      claim: (id, until, n) => repos.analyses.systemClaim(id, until, n),
      release: (id) => repos.analyses.systemRelease(id),
      run: async (id) => { runs.push(id); await gate; },
      now: () => now,
    }));
    const first = handler(req(analysisId, tokenFor(analysisId)));
    await new Promise((r) => setTimeout(r, 5));
    expect((await handler(req(analysisId, tokenFor(analysisId)))).status).toBe(409);
    release();
    expect((await first).status).toBe(204);
    expect(runs).toEqual([analysisId]);
    // Liberada: un reintento posterior puede reanudar.
    expect(await repos.analyses.systemClaim(analysisId, new Date(now.getTime() + JOB_LEASE_MS), now)).toBe(true);
  });

  it("rechaza sin token y no ejecuta nada", async () => {
    const { repos, analysisId } = await setup();
    let ran = false;
    const handler = createBackgroundHandler(() => ({
      secret: SECRET, claim: (id, u, n) => repos.analyses.systemClaim(id, u, n), release: async () => {}, run: async () => void (ran = true), now: () => now,
    }));
    expect((await handler(req(analysisId))).status).toBe(401);
    expect((await handler(req("../../etc", tokenFor("../../etc")))).status).toBe(400);
    expect(ran).toBe(false);
  });

  it("si el pipeline lanza (infraestructura), libera la reserva y propaga el error para que Netlify reintente", async () => {
    const { repos, analysisId } = await setup();
    const handler = createBackgroundHandler(() => ({
      secret: SECRET, claim: (id, u, n) => repos.analyses.systemClaim(id, u, n), release: (id) => repos.analyses.systemRelease(id),
      run: async () => { throw new Error("db down"); }, now: () => now,
    }));
    await expect(handler(req(analysisId, tokenFor(analysisId)))).rejects.toThrow("db down");
    expect(await repos.analyses.systemClaim(analysisId, new Date(now.getTime() + 1000), now)).toBe(true);
  });

  it("no reserva análisis terminados y respeta la caducidad de la reserva", async () => {
    const { repos, analysisId } = await setup();
    expect(await repos.analyses.systemClaim(analysisId, new Date(now.getTime() + 1000), now)).toBe(true);
    expect(await repos.analyses.systemClaim(analysisId, new Date(now.getTime() + 2000), now)).toBe(false);
    const later = new Date(now.getTime() + 1500); // la reserva caducó (ejecutor muerto)
    expect(await repos.analyses.systemClaim(analysisId, new Date(later.getTime() + 1000), later)).toBe(true);
    await repos.analyses.systemRelease(analysisId);
    await repos.analyses.systemSetStatus(analysisId, "COMPLETED");
    expect(await repos.analyses.systemClaim(analysisId, new Date(now.getTime() + 1000), now)).toBe(false);
  });
});

describe("runner de Netlify", () => {
  it("invoca la función con un token verificable", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const t = 1_800_000_000_000;
    const runner = createNetlifyJobRunner({
      functionUrl: "https://app/.netlify/functions/run-analysis-background",
      secret: SECRET,
      now: () => t,
      fetch: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(null, { status: 202 }); }) as typeof fetch,
    });
    await runner.enqueue("abc12345");
    expect(calls).toHaveLength(1);
    const h = (calls[0]!.init.headers as Record<string, string>)["x-sci-job"]!;
    expect(verifyJobToken(SECRET, "abc12345", h, t / 1000)).toBe(true);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ analysisId: "abc12345" });
  });

  it("valida la configuración: netlify exige JOB_SECRET; direct exige S3", () => {
    expect(() => getEnv({ JOB_RUNNER: "netlify" })).toThrow(/JOB_SECRET/);
    expect(() => getEnv({ UPLOAD_MODE: "direct" })).toThrow(/STORAGE_DRIVER=s3/);
    expect(jobFunctionUrl(getEnv({ APP_URL: "https://a.netlify.app/" }))).toBe("https://a.netlify.app/.netlify/functions/run-analysis-background");
  });
});

describe("subida directa al bucket", () => {
  /** Almacenamiento local con presignPut simulado: el "PUT del navegador" es storage.put. */
  function makeDeps(uploadMode: "direct" | "multipart" = "direct") {
    const local = createLocalStorage(mkdtempSync(path.join(tmpdir(), "scivalid-direct-")));
    const presigned: { key: string; contentLength: number }[] = [];
    const storage: StorageProvider = {
      ...local,
      async presignPut(key, opts) { presigned.push({ key, contentLength: opts.contentLength }); return `https://bucket.example/${key}?sig=1`; },
    };
    const queued: string[] = [];
    const env = { ...getEnv({ NODE_ENV: "test", APP_URL: APP, MAX_PDF_SIZE_MB: "1" }), UPLOAD_MODE: uploadMode } as AppDeps["env"];
    const d: AppDeps = {
      repos: createMemoryRepositories(), env, storage, inspectPdf, llmConnected: false,
      jobs: { enqueue: (id) => void queued.push(id) },
      limiters: { login: createMemoryRateLimiter(5, 1e5), register: createMemoryRateLimiter(9, 1e5), upload: createMemoryRateLimiter(3, 1e5), lookup: createMemoryRateLimiter(5, 1e5) },
    };
    return { d, local, presigned, queued };
  }
  const post = (url: string, body: unknown, cookie?: string) =>
    new Request(APP + url, { method: "POST", headers: { "content-type": "application/json", origin: APP, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  async function signUp(d: AppDeps, email = "ana@example.org") {
    const res = await registerHandler(d)(post("/api/register", { name: "Dra. Ana", email, password: "patologia2026" }));
    return res.headers.get("set-cookie")!.split(";")[0]!;
  }

  it("flujo completo: presign → PUT → complete crea el análisis y limpia incoming/", async () => {
    const { d, local, presigned, queued } = makeDeps();
    const cookie = await signUp(d);
    const bytes = pdf("ok.pdf");
    const res = await presignHandler(d)(post("/api/uploads/presign", { fileName: "paper.pdf", size: bytes.byteLength, contentType: "application/pdf" }, cookie));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { uploadId: string; url: string; headers: Record<string, string> };
    expect(body.url).toContain("/incoming/");
    expect(body.headers).toEqual({ "Content-Type": "application/pdf" });
    expect(presigned[0]!.contentLength).toBe(bytes.byteLength);

    await local.put(presigned[0]!.key, bytes, "application/pdf"); // el PUT del navegador

    const done = await completeHandler(d)(post("/api/uploads/complete", { uploadId: body.uploadId, fileName: "paper.pdf" }, cookie));
    expect(done.status).toBe(202);
    const { analysisId } = (await done.json()) as { analysisId: string };
    expect(queued).toEqual([analysisId]);
    expect(await local.size(presigned[0]!.key)).toBeNull();
  });

  it("aplica las mismas validaciones: tamaño, tipo, firma %PDF e inspección", async () => {
    const { d, local, presigned } = makeDeps();
    const cookie = await signUp(d);
    expect((await presignHandler(d)(post("/api/uploads/presign", { fileName: "big.pdf", size: 2 * 1024 * 1024, contentType: "application/pdf" }, cookie))).status).toBe(413);
    expect((await presignHandler(d)(post("/api/uploads/presign", { fileName: "x.docx", size: 10, contentType: "application/msword" }, cookie))).status).toBe(400);

    // Se firma un PDF pequeño pero se sube otra cosa: complete lo rechaza y lo borra.
    const p = (await (await presignHandler(d)(post("/api/uploads/presign", { fileName: "a.pdf", size: 20, contentType: "application/pdf" }, cookie))).json()) as { uploadId: string };
    await local.put(presigned.at(-1)!.key, new TextEncoder().encode("<html>not a pdf</html>"), "application/pdf");
    expect((await completeHandler(d)(post("/api/uploads/complete", { uploadId: p.uploadId, fileName: "a.pdf" }, cookie))).status).toBe(400);
    expect(await local.size(presigned.at(-1)!.key)).toBeNull();

    // PDF con JavaScript: la inspección de seguridad lo rechaza igual que en multipart.
    const q = (await (await presignHandler(d)(post("/api/uploads/presign", { fileName: "js.pdf", size: 20, contentType: "application/pdf" }, cookie))).json()) as { uploadId: string };
    await local.put(presigned.at(-1)!.key, pdf("js.pdf"), "application/pdf");
    expect((await completeHandler(d)(post("/api/uploads/complete", { uploadId: q.uploadId, fileName: "js.pdf" }, cookie))).status).toBe(400);
  });

  it("un usuario no puede completar la subida de otro (la clave incluye su id)", async () => {
    const { d, local, presigned } = makeDeps();
    const ana = await signUp(d, "ana@example.org");
    const bob = await signUp(d, "bob@example.org");
    const p = (await (await presignHandler(d)(post("/api/uploads/presign", { fileName: "a.pdf", size: 100, contentType: "application/pdf" }, ana))).json()) as { uploadId: string };
    await local.put(presigned[0]!.key, pdf("ok.pdf"), "application/pdf");
    expect((await completeHandler(d)(post("/api/uploads/complete", { uploadId: p.uploadId, fileName: "a.pdf" }, bob))).status).toBe(404);
    expect((await completeHandler(d)(post("/api/uploads/complete", { uploadId: "../../x", fileName: "a.pdf" }, ana))).status).toBe(400);
  });

  it("rechaza tamaños excesivos sin descargarlos, y sin sesión, origen o modo direct", async () => {
    const { d, local } = makeDeps();
    const cookie = await signUp(d);
    const users = await d.repos.users.findByEmail("ana@example.org");
    const uploadId = "11111111-2222-4333-8444-555555555555";
    await local.put(incomingStorageKey(users!.id, uploadId), new Uint8Array(1024 * 1024 + 1), "application/pdf");
    let downloaded = false;
    const watched: AppDeps = { ...d, storage: { ...d.storage, get: async (k) => { downloaded = true; return d.storage.get(k); } } };
    expect((await completeHandler(watched)(post("/api/uploads/complete", { uploadId, fileName: "a.pdf" }, cookie))).status).toBe(413);
    expect(downloaded).toBe(false);

    expect((await presignHandler(d)(post("/api/uploads/presign", { fileName: "a.pdf", size: 10, contentType: "application/pdf" }))).status).toBe(401);
    const foreign = new Request(APP + "/api/uploads/presign", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", cookie }, body: "{}" });
    expect((await presignHandler(d)(foreign)).status).toBe(403);
    const m = makeDeps("multipart");
    const c2 = await signUp(m.d);
    expect((await presignHandler(m.d)(post("/api/uploads/presign", { fileName: "a.pdf", size: 10, contentType: "application/pdf" }, c2))).status).toBe(404);
  });

  it("el límite de subidas se aplica en presign", async () => {
    const { d } = makeDeps();
    const cookie = await signUp(d);
    const ask = () => presignHandler(d)(post("/api/uploads/presign", { fileName: "a.pdf", size: 10, contentType: "application/pdf" }, cookie));
    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
  });
});
