// Contrato del proveedor LLM. Los servicios nunca llaman a un SDK
// directamente: reciben un LLMProvider inyectado. Así se cambia de
// proveedor sin tocar la lógica de evaluación, y se prueba sin red.

export interface LLMRequest {
  /** Instrucciones del sistema (reglas fijas del servicio). */
  instructions: string;
  /** Contenido del usuario: el texto del artículo, delimitado como dato. */
  input: string;
  /** JSON Schema estricto de la salida. */
  schema: Record<string, unknown>;
  schemaName: string;
  maxOutputTokens?: number;
  /** Para trazabilidad y límites de coste. */
  purpose: string;
}

export interface LLMResponse {
  /** JSON ya parseado (aún sin validar reglas de negocio). */
  output: unknown;
  model: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export class LLMError extends Error {
  constructor(
    message: string,
    readonly kind: "refusal" | "incomplete" | "http" | "auth" | "rate_limit" | "invalid_json" | "timeout",
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

export interface LLMProvider {
  readonly id: string;
  readonly model: string;
  complete(req: LLMRequest): Promise<LLMResponse>;
}
