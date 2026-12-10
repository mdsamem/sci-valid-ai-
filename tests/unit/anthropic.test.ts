// Proveedor Claude (Anthropic Messages API) con salidas estructuradas, sin red.
import { describe, expect, it } from "vitest";
import { adaptSchema, createAnthropicProvider, normalizeEnums } from "@/server/ai/providers/anthropic";
import { enumOf, nullable, obj, str } from "@/server/ai/schema";
import { LLMError } from "@/server/ai/types";
import { getEnv } from "@/server/config/env";

const schema = obj({ verdict: enumOf(["LOW", "HIGH"]), note: nullable(str("short")), level: nullable(enumOf(["A", "B"])) });
const req = { instructions: "Rules", input: "<paper>text</paper>", schema, schemaName: "t", purpose: "test" };

function fakeFetch(responses: { status: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)]!;
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const ok = (text: string, stop = "end_turn") => ({ status: 200, body: { model: "claude-sonnet-5-5", stop_reason: stop, content: [{ type: "text", text }], usage: { input_tokens: 10, output_tokens: 5 } } });

describe("proveedor Anthropic", () => {
  it("envía output_config.format con el esquema, cabeceras correctas y parsea el texto JSON", async () => {
    const { f, calls } = fakeFetch([ok('{"verdict":"high","note":null,"level":"b"}')]);
    const p = createAnthropicProvider({ apiKey: "sk-ant-test", model: "claude-sonnet-5-5", fetch: f });
    const r = await p.complete(req);
    expect(calls[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    const h = calls[0]!.init.headers as Record<string, string>;
    expect(h["x-api-key"]).toBe("sk-ant-test");
    expect(h["anthropic-version"]).toBe("2023-06-01");
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(body.model).toBe("claude-sonnet-5-5");
    expect(body.system).toBe("Rules");
    expect(body.messages).toEqual([{ role: "user", content: "<paper>text</paper>" }]);
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.output_config.format.schema.additionalProperties).toBe(false);
    // Mayúsculas de enum normalizadas (la documentación no las garantiza).
    expect(r.output).toEqual({ verdict: "HIGH", note: null, level: "B" });
    expect(r.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
  });

  it("los enum anulables admiten null en el esquema enviado", () => {
    const adapted = adaptSchema(schema) as { properties: Record<string, { enum?: unknown[] }> };
    expect(adapted.properties.level!.enum).toEqual(["A", "B", null]);
    expect(adapted.properties.verdict!.enum).toEqual(["LOW", "HIGH"]);
    expect((adaptSchema({ type: "integer", minimum: 0, maximum: 100, description: "score" }) as { description: string; minimum?: number }).minimum).toBeUndefined();
  });

  it("clave rechazada, rechazo del modelo y respuesta truncada dan errores claros sin reintentar", async () => {
    for (const [resp, kind] of [
      [{ status: 401, body: { error: { message: "invalid x-api-key" } } }, "auth"],
      [ok("I can't help with that", "refusal"), "refusal"],
      [ok('{"verdict":"LO', "max_tokens"), "incomplete"],
    ] as const) {
      const { f, calls } = fakeFetch([resp]);
      const p = createAnthropicProvider({ apiKey: "k", model: "m", fetch: f, sleep: async () => {} });
      let err: unknown;
      try { await p.complete(req); } catch (e) { err = e; }
      expect(err instanceof LLMError && err.kind).toBe(kind);
      expect(calls).toHaveLength(1);
    }
  });

  it("reintenta ante sobrecarga (529) y límite (429)", async () => {
    const { f, calls } = fakeFetch([{ status: 529, body: {} }, { status: 429, body: {} }, ok('{"verdict":"LOW","note":"x","level":null}')]);
    const p = createAnthropicProvider({ apiKey: "k", model: "m", fetch: f, sleep: async () => {} });
    expect((await p.complete(req)).output).toEqual({ verdict: "LOW", note: "x", level: null });
    expect(calls).toHaveLength(3);
  });

  it("si la API rechaza el esquema (400), repite sin output_config y extrae el JSON del texto", async () => {
    const { f, calls } = fakeFetch([
      { status: 400, body: { error: { message: "output_config.format: schema is too complex" } } },
      ok('Here it is:\n{"verdict":"LOW","note":null,"level":"A"}'),
    ]);
    const p = createAnthropicProvider({ apiKey: "k", model: "m", fetch: f });
    expect((await p.complete(req)).output).toEqual({ verdict: "LOW", note: null, level: "A" });
    const second = JSON.parse(calls[1]!.init.body as string);
    expect(second.output_config).toBeUndefined();
    expect(second.system.includes("JSON Schema")).toBe(true);
  });

  it("con clave de Anthropic se elige Claude aunque también exista la de OpenAI", () => {
    expect(getEnv({ ANTHROPIC_API_KEY: "sk-ant-x", OPENAI_API_KEY: "sk-y" }).LLM_PROVIDER).toBe("anthropic");
    expect(getEnv({ OPENAI_API_KEY: "sk-y" }).LLM_PROVIDER).toBe("openai");
    expect(normalizeEnums(["low"], { type: "array", items: { type: "string", enum: ["LOW"] } })).toEqual(["LOW"]);
  });
});

describe("tolerancia de longitud en las salidas de IA", () => {
  it("un texto algo más largo que la guía se acepta; uno desbocado no", async () => {
    const { zOptText, zText } = await import("@/server/ai/services/zod-common");
    expect(zOptText(400).safeParse("x".repeat(900)).success).toBe(true);
    expect(zOptText(400).safeParse("x".repeat(1201)).success).toBe(false);
    expect(zText(200).safeParse("  ").success).toBe(false);
  });
});
