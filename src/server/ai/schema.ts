// Constructores mínimos de JSON Schema para Structured Outputs en modo
// estricto: todos los campos obligatorios, additionalProperties: false,
// y los opcionales como tipo anulable.

type S = Record<string, unknown>;

export const str = (description?: string): S => ({ type: "string", ...(description && { description }) });
export const int = (description?: string): S => ({ type: "integer", ...(description && { description }) });
export const bool = (description?: string): S => ({ type: "boolean", ...(description && { description }) });
export const nullable = (s: S): S => ({ ...s, type: [s.type as string, "null"] });
export const enumOf = (values: readonly string[], description?: string): S => ({ type: "string", enum: [...values], ...(description && { description }) });
export const arr = (items: S, description?: string): S => ({ type: "array", items, ...(description && { description }) });
export const obj = (properties: Record<string, S>): S => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

/** Puntuación 0–100 o null (no evaluable). El rango se valida después con Zod. */
export const score = (what: string) => nullable(int(`${what}, integer 0-100 (higher is better), or null if it cannot be assessed from the paper`));

export const finding = obj({
  type: enumOf(["STRENGTH", "LIMITATION", "CRITICAL_CONCERN"]),
  severity: enumOf(["LOW", "MODERATE", "HIGH", "CRITICAL"]),
  title: str("One short sentence"),
  description: str("1-3 sentences explaining the finding and why it matters"),
  quote: nullable(str("Verbatim sentence copied exactly from the paper that supports this finding, max 300 characters; null if the finding is about something the paper does NOT report")),
});
