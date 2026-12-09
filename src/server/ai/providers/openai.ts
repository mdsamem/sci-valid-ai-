import { LLMError, type LLMProvider, type LLMRequest, type LLMResponse } from "../types";

// OpenAI Responses API con Structured Outputs (text.format = json_schema, strict).
// Documentación: https://developers.openai.com/api/docs/guides/structured-outputs
// Solo se usa en el servidor; la clave nunca llega al navegador.

const ENDPOINT = "https://api.openai.com/v1/responses";

interface ResponsesBody {
  status?: string;
  model?: string;
  incomplete_details?: { reason?: string } | null;
  error?: { message?: string } | null;
  output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
}

export interface OpenAIOptions {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export function createOpenAIProvider(opts: OpenAIOptions): LLMProvider {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const maxRetries = opts.maxRetries ?? 2;

  async function once(req: LLMRequest): Promise<LLMResponse> {
    let res: Response;
    try {
      res = await doFetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 120_000),
        body: JSON.stringify({
          model: opts.model,
          instructions: req.instructions,
          input: req.input,
          store: false, // no conservar la respuesta para recuperarla después (rigen las políticas de datos de la API)
          max_output_tokens: req.maxOutputTokens ?? 8000,
          text: { format: { type: "json_schema", name: req.schemaName, schema: req.schema, strict: true } },
        }),
      });
    } catch (e) {
      const timeout = (e as { name?: string })?.name === "TimeoutError";
      throw new LLMError(timeout ? "The AI request timed out." : "Could not reach the AI provider.", timeout ? "timeout" : "http", true);
    }

    const body = (await res.json().catch(() => ({}))) as ResponsesBody;
    if (res.status === 401 || res.status === 403) throw new LLMError("The AI provider rejected the API key.", "auth", false);
    if (res.status === 429) throw new LLMError("The AI provider rate limit was reached.", "rate_limit", true);
    if (!res.ok) throw new LLMError(`AI provider error (${res.status})${body.error?.message ? `: ${body.error.message}` : ""}`, "http", res.status >= 500);

    if (body.status === "incomplete") {
      throw new LLMError(`The AI response was incomplete (${body.incomplete_details?.reason ?? "unknown reason"}).`, "incomplete", false);
    }
    const parts = (body.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? []);
    const refusal = parts.find((p) => p.type === "refusal");
    if (refusal) throw new LLMError(`The AI model declined: ${refusal.refusal ?? ""}`.trim(), "refusal", false);
    const text = parts.filter((p) => p.type === "output_text").map((p) => p.text ?? "").join("");
    let output: unknown;
    try {
      output = JSON.parse(text);
    } catch {
      throw new LLMError("The AI response was not valid JSON.", "invalid_json", false);
    }
    return {
      output,
      model: body.model ?? opts.model,
      usage: { inputTokens: body.usage?.input_tokens ?? 0, outputTokens: body.usage?.output_tokens ?? 0 },
    };
  }

  return {
    id: "openai",
    model: opts.model,
    async complete(req) {
      for (let attempt = 0; ; attempt++) {
        try {
          return await once(req);
        } catch (e) {
          if (!(e instanceof LLMError) || !e.retryable || attempt >= maxRetries) throw e;
          await sleep(2000 * 2 ** attempt); // 2 s, 4 s
        }
      }
    },
  };
}
