import "server-only";
import { createHash } from "node:crypto";
import { constants as zlibConstants, inflateSync } from "node:zlib";

// Inspección de seguridad de un PDF antes de guardarlo.
// Usa pdf.js (Mozilla) en modo servidor, sin ejecutar scripts ni fuentes.

export type PdfRejection =
  | "not_pdf"
  | "encrypted"
  | "corrupt"
  | "too_many_pages"
  | "javascript"
  | "launch_action"
  | "embedded_files"
  | "no_text";

export type PdfInspection =
  | { ok: true; pageCount: number; sha256: string; title: string | null }
  | { ok: false; reason: PdfRejection; message: string };

const MESSAGES: Record<PdfRejection, string> = {
  not_pdf: "This file is not a valid PDF.",
  encrypted: "Password-protected PDFs cannot be analyzed. Upload an unprotected copy.",
  corrupt: "The PDF appears to be damaged and could not be read.",
  too_many_pages: "The PDF has too many pages.",
  javascript: "The PDF contains embedded JavaScript and was rejected for security reasons.",
  launch_action: "The PDF contains actions that launch external programs and was rejected.",
  embedded_files: "The PDF contains embedded files and was rejected for security reasons. Upload the article without attachments.",
  no_text: "This PDF has no text layer (it looks scanned). Scanned papers are not supported yet.",
};

const reject = (reason: PdfRejection, detail?: string): PdfInspection => ({
  ok: false,
  reason,
  message: detail ? `${MESSAGES[reason]} ${detail}` : MESSAGES[reason],
});

function scanText(text: string): PdfRejection | null {
  if (/\/Launch\b/.test(text)) return "launch_action";
  if (/\/(JavaScript|JS)\b/.test(text)) return "javascript";
  if (/\/EmbeddedFiles?\b/.test(text)) return "embedded_files";
  return null;
}

/** Límite de descompresión total (defensa contra "bombas zip"). */
const MAX_INFLATED_BYTES = 64 * 1024 * 1024;

/**
 * Patrones peligrosos en el PDF, sin depender de pdf.js:
 * 1. Objetos sin comprimir.
 * 2. Flujos de objetos comprimidos (/Type /ObjStm, PDF ≥ 1.5), donde un
 *    diccionario con /JS o /JavaScript no se ve en el texto crudo.
 * pdf.js añade una segunda comprobación, pero su API cambia entre versiones
 * (en 6.5 getJSActions dejó de detectar acciones dentro de ObjStm).
 */
export function scanPdfBytes(bytes: Uint8Array): PdfRejection | null {
  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");
  const raw = scanText(text);
  if (raw) return raw;

  // Cifrado: los flujos no se pueden leer sin la clave; pdf.js lo rechaza como "encrypted".
  if (/\/Encrypt\b/.test(text)) return null;

  let inflatedTotal = 0;
  // Búsqueda lineal: solo se examinan los diccionarios que declaran /Type /ObjStm.
  const objStmRe = /\/Type\s*\/ObjStm\b/g;
  for (let m: RegExpExecArray | null; (m = objStmRe.exec(text)); ) {
    const kw = text.indexOf("stream", m.index);
    if (kw < 0 || kw - m.index > 4000) continue;
    const dict = text.slice(Math.max(0, text.lastIndexOf(" obj", m.index)), kw);
    const start = kw + 6 + (text[kw + 6] === "\r" ? 1 : 0) + (text[kw + 6 + (text[kw + 6] === "\r" ? 1 : 0)] === "\n" ? 1 : 0);
    const lenMatch = /\/Length\s+(\d+)\b(?!\s+\d+\s+R)/.exec(dict);
    const endKw = text.indexOf("endstream", start);
    const end = lenMatch && start + Number(lenMatch[1]) <= bytes.byteLength ? start + Number(lenMatch[1]) : endKw;
    if (end <= start) return "corrupt";
    const filters = (/\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dict)?.[1] ?? "").match(/\/\w+/g) ?? [];
    if (filters.some((f) => f !== "/FlateDecode")) return "corrupt"; // filtro que no podemos revisar
    let out: Buffer;
    try {
      out = filters.length
        ? inflateSync(bytes.subarray(start, end), { maxOutputLength: Math.max(1, MAX_INFLATED_BYTES - inflatedTotal), finishFlush: zlibConstants.Z_SYNC_FLUSH })
        : Buffer.from(bytes.subarray(start, end));
    } catch {
      // Flujo de objetos ilegible o excesivo: no se puede comprobar que sea seguro.
      return "corrupt";
    }
    inflatedTotal += out.byteLength;
    const found = scanText(out.toString("latin1"));
    if (found) return found;
    if (inflatedTotal >= MAX_INFLATED_BYTES) return "corrupt";
  }
  return null;
}

export async function inspectPdf(bytes: Uint8Array, opts: { maxPages: number }): Promise<PdfInspection> {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  if (!head.includes("%PDF-")) return reject("not_pdf");

  const raw = scanPdfBytes(bytes);
  if (raw) return reject(raw);

  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // pdf.js puede modificar el buffer: se le pasa una copia.
  const task = getDocument({
    data: bytes.slice(),
    enableXfa: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
    verbosity: 0,
  });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    const name = (e as { name?: string })?.name;
    return name === "PasswordException" ? reject("encrypted") : reject("corrupt");
  }

  try {
    if (doc.numPages > opts.maxPages) return reject("too_many_pages", `Maximum ${opts.maxPages}, this one has ${doc.numPages}.`);

    const [jsActions, attachments] = await Promise.all([doc.getJSActions(), doc.getAttachments()]);
    if (jsActions && Object.keys(jsActions).length > 0) return reject("javascript");
    if (attachments && Object.keys(attachments).length > 0) return reject("embedded_files");

    let hasText = false;
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const pageJs = await page.getJSActions();
      if (pageJs && Object.keys(pageJs).length > 0) return reject("javascript");
      if (!hasText && i <= 3) {
        const content = await page.getTextContent();
        hasText = content.items.some((it) => "str" in it && it.str.trim().length > 0);
      }
      page.cleanup();
    }
    if (!hasText) return reject("no_text");

    const meta = await doc.getMetadata().catch(() => null);
    const info = meta?.info as { Title?: unknown } | undefined;
    const title = typeof info?.Title === "string" && info.Title.trim() ? info.Title.trim().slice(0, 500) : null;

    return { ok: true, pageCount: doc.numPages, sha256: createHash("sha256").update(bytes).digest("hex"), title };
  } finally {
    await task.destroy();
  }
}
