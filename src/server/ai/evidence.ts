// Verificación de citas: una cita del modelo solo se conserva si aparece
// literalmente en el texto del PDF (normalizando espacios, comillas, guiones
// y mayúsculas). La página se calcula aquí, no se toma del modelo.

const norm = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/-\s+(?=[a-z])/g, "") // guion de fin de línea
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();

export interface QuoteIndex {
  /** Devuelve la página (1-based) donde aparece la cita, o null si no aparece. */
  locate(quote: string): number | null;
}

export function buildQuoteIndex(pages: string[]): QuoteIndex {
  const normalized = pages.map(norm);
  const joined = normalized.join(" ");
  return {
    locate(quote) {
      const q = norm(quote).replace(/^[."'…\s]+|[."'…\s]+$/g, "");
      if (q.length < 12) return null; // demasiado corta para ser una evidencia útil
      const i = normalized.findIndex((p) => p.includes(q));
      if (i >= 0) return i + 1;
      // Cita que cruza un salto de página.
      return joined.includes(q) ? (normalized.findIndex((p) => p.includes(q.slice(0, 40))) + 1 || null) : null;
    },
  };
}
