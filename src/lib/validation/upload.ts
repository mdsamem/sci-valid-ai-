// Validación de PDF compartida por cliente (Fase 3) y servidor (Fase 4).
// El cliente valida para dar feedback inmediato; el servidor SIEMPRE repite
// la validación con los bytes completos.

export const DEFAULT_MAX_PDF_MB = 25;

export type PdfCheck = { ok: true } | { ok: false; code: "type" | "size" | "empty" | "signature"; message: string };

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

export function checkPdfMeta(file: { name: string; size: number; type: string }, maxMb = DEFAULT_MAX_PDF_MB): PdfCheck {
  const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksPdf) return { ok: false, code: "type", message: "Only PDF files are accepted." };
  if (file.size === 0) return { ok: false, code: "empty", message: "The file is empty." };
  if (file.size > maxMb * 1024 * 1024) {
    return { ok: false, code: "size", message: `The file is larger than ${maxMb} MB.` };
  }
  return { ok: true };
}

/** Comprueba la firma "%PDF-" en los primeros bytes (el PDF puede tener basura antes, hasta 1 KB). */
export function checkPdfSignature(head: Uint8Array): PdfCheck {
  const limit = Math.min(head.length - PDF_MAGIC.length, 1024);
  for (let i = 0; i <= limit; i++) {
    if (PDF_MAGIC.every((b, j) => head[i + j] === b)) return { ok: true };
  }
  return { ok: false, code: "signature", message: "This file does not look like a valid PDF." };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
