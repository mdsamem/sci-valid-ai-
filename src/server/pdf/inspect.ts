import "server-only";
import { createHash } from "node:crypto";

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

/** Patrones peligrosos en objetos sin comprimir. pdf.js cubre los que van en flujos comprimidos. */
function scanRaw(bytes: Uint8Array): PdfRejection | null {
  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");
  if (/\/Launch\b/.test(text)) return "launch_action";
  if (/\/(JavaScript|JS)\b/.test(text)) return "javascript";
  if (/\/EmbeddedFiles?\b/.test(text)) return "embedded_files";
  return null;
}

export async function inspectPdf(bytes: Uint8Array, opts: { maxPages: number }): Promise<PdfInspection> {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  if (!head.includes("%PDF-")) return reject("not_pdf");

  const raw = scanRaw(bytes);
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
