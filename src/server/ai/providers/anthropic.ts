import { LLMError, type LLMProvider, type LLMRequest, type LLMResponse } from "../types";

// Anthropic Messages API con salidas estructuradas (output_config.format = json_schema).
// Documentación: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
// Solo se usa en el servidor; la clave nunca llega al navegador.

const ENDPOINT = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";

interface MessagesBody {
  model?: string;
  stop_reason?: string | null;
  content?: { type: string; text?: string }[];
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { type?: string; message?: string };
}

export interface AnthropicOptions {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

type S = Record<string, unknown>;

/**
 * Adapta el esquema estricto (pensado también para OpenAI) a Claude:
 * - Un enum anulable debe admitir null explícitamente.
 * - Restricciones numéricas/longitud que la API no acepta pasan a la descripción
 *   (los rangos se validan después con Zod de todos modos).
 */
export function adaptSchema(schema: S): S {
  const moved = ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "pattern", "format"];
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== "object") return node;
    const out: S = {};
    const notes: string[] = [];
    for (const [k, v] of Object.entries(node as S)) {
      if (moved.includes(k) && typeof v !== "object") notes.push(`${k}: ${String(v)}`);
      else out[k] = k === "properties" ? Object.fromEntries(Object.entries(v as S).map(([pk, pv]) => [pk, walk(pv)])) : walk(v);
    }
    if (Array.isArray(out.type) && (out.type as string[]).includes("null") && Array.isArray(out.enum) && !(out.enum as unknown[]).includes(null)) {
      out.enum = [...(out.enum as unknown[]), null];
    }
    if (notes.length) out.description = [out.description, `(${notes.join(", ")})`].filter(Boolean).join(" ");
    return out;
  };
  return walk(schema) as S;
}

/** La documentación avisa que las mayúsculas de los enum no están garantizadas: se normalizan. */
export function normalizeEnums(value: unknown, schema: S): unknown {
  if (Array.isArray(value)) return schema.items ? value.map((v) => normalizeEnums(v, schema.items as S)) : value;
  if (value && typeof value === "object" && schema.properties) {
    const props = schema.properties as Record<string, S>;
    return Object.fromEntries(Object.entries(value as S).map(([k, v]) => [k, props[k] ? normalizeEnums(v, props[k]) : v]));
  }
  if (typeof value === "string" && Array.isArray(schema.enum)) {
    const hit = (schema.enum as unknown[]).find((e) => typeof e === "string" && e.toLowerCase() === value.toLowerCase());
    return hit ?? value;
  }
  return value;
}

/** Extrae el primer objeto JSON de un texto (modo de respaldo sin output_config). */
function parseJsonLoose(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
    throw new Error("no JSON");
  }
}

export function createAnthropicProvider(opts: AnthropicOptions): LLMProvider {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const maxRetries = opts.maxRetries ?? 2;

  async function once(req: LLMRequest, structured: boolean): Promise<LLMResponse> {
    const schema = adaptSchema(req.schema);
    const system = structured
      ? req.instructions
      : `${req.instructions}\n\nRespond with ONLY a JSON object (no prose, no code fences) that validates against this JSON Schema:\n${JSON.stringify(schema)}`;
    let res: Response;
    try {
      res = await doFetch(ENDPOINT, {
        method: "POST",
        headers: { "x-api-key": opts.apiKey, "anthropic-version": API_VERSION, "content-type": "application/json" },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 180_000),
        body: JSON.stringify({
          model: opts.model,
          // Margen amplio: solo se cobra lo generado, y un JSON cortado no sirve.
          max_tokens: Math.max(req.maxOutputTokens ?? 8000, 16000),
          system,
          messages: [{ role: "user", content: req.input }],
          ...(structured && { output_config: { format: { type: "json_schema", schema } } }),
        }),
      });
    } catch (e) {
      const timeout = (e as { name?: string })?.name === "TimeoutError";
      throw new LLMError(timeout ? "The AI request timed out." : "Could not reach the AI provider.", timeout ? "timeout" : "http", true);
    }

    const body = (await res.json().catch(() => ({}))) as MessagesBody;
    if (res.status === 401 || res.status === 403) throw new LLMError("The AI provider rejected the API key.", "auth", false);
    if (res.status === 429) throw new LLMError("The AI provider rate limit was reached.", "rate_limit", true);
    if (res.status === 529) throw new LLMError("The AI provider is overloaded. Try again shortly.", "http", true);
    if (!res.ok) {
      const msg = body.error?.message ?? "";
      // Esquema demasiado complejo u otra limitación de salidas estructuradas: se repite sin ellas.
      if (structured && res.status === 400 && /schema|output_config|json_schema|grammar|compil/i.test(msg)) {
        return once(req, false);
      }
      throw new LLMError(`AI provider error (${res.status})${msg ? `: ${msg}` : ""}`, "http", res.status >= 500);
    }

    if (body.stop_reason === "refusal") throw new LLMError("The AI model declined to complete this step.", "refusal", false);
    if (body.stop_reason === "max_tokens") throw new LLMError("The AI response was incomplete (max_tokens).", "incomplete", false);
    const text = (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    let output: unknown;
    try {
      output = structured ? JSON.parse(text) : parseJsonLoose(text);
    } catch {
      throw new LLMError("The AI response was not valid JSON.", "invalid_json", false);
    }
    return {
      output: normalizeEnums(output, schema),
      model: body.model ?? opts.model,
      usage: { inputTokens: body.usage?.input_tokens ?? 0, outputTokens: body.usage?.output_tokens ?? 0 },
    };
  }

  return {
    id: "anthropic",
    model: opts.model,
    async complete(req) {
      for (let attempt = 0; ; attempt++) {
        try {
          return await once(req, true);
        } catch (e) {
          if (!(e instanceof LLMError) || !e.retryable || attempt >= maxRetries) throw e;
          await sleep(2000 * 2 ** attempt); // 2 s, 4 s
        }
      }
    },
  };
}
