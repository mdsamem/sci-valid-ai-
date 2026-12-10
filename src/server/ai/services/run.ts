import type { z } from "zod";
import type { FindingView } from "@/types/view";
import type { QuoteIndex } from "../evidence";
import { LLMError, type LLMProvider } from "../types";

export interface ServiceContext {
  llm: LLMProvider;
  quotes: QuoteIndex;
}

/**
 * Llama al modelo y valida la salida con Zod (reglas que el JSON Schema no
 * expresa: rangos, longitudes). Un reintento con el error como pista; si
 * vuelve a fallar, el paso falla. Nunca se "arregla" una salida inválida.
 */
export async function runStructured<T>(
  ctx: Pick<ServiceContext, "llm">,
  req: { purpose: string; instructions: string; input: string; schema: Record<string, unknown>; schemaName: string; zod: z.ZodType<T>; maxOutputTokens?: number },
): Promise<T> {
  let hint = "";
  let lastIssues = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const { zod: _z, ...llmReq } = req;
    const res = await ctx.llm.complete({ ...llmReq, input: req.input + hint });
    const parsed = req.zod.safeParse(res.output);
    if (parsed.success) return parsed.data;
    lastIssues = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    hint = `\n\nYour previous answer was rejected by validation: ${lastIssues}. Answer again following the schema and ranges exactly.`;
  }
  throw new LLMError(`The AI output for ${req.purpose} did not pass validation (${lastIssues.slice(0, 200)}).`, "invalid_json", false);
}

export interface RawFinding {
  type: FindingView["type"];
  severity: FindingView["severity"];
  title: string;
  description: string;
  quote: string | null;
}

/** Convierte hallazgos del modelo: verifica cada cita y calcula su página. */
export function toFindings(raw: RawFinding[], category: string, quotes: QuoteIndex): { findings: FindingView[]; droppedQuotes: number } {
  let droppedQuotes = 0;
  const findings = raw.map((f, i) => {
    const page = f.quote ? quotes.locate(f.quote) : null;
    if (f.quote && page == null) droppedQuotes++;
    return {
      id: `${category}-${i + 1}`,
      category,
      type: f.type,
      severity: f.type === "CRITICAL_CONCERN" ? "CRITICAL" : f.severity,
      title: f.title,
      description: f.description,
      evidenceQuote: page != null ? f.quote! : undefined,
      pageNumber: page ?? undefined,
      provenance: "LLM" as const,
    } satisfies FindingView;
  });
  return { findings, droppedQuotes };
}
