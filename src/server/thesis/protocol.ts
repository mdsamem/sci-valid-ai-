// Lectura del protocolo subido por el residente: PDF o Word (.docx).
// Solo se conserva el TEXTO; el archivo no se guarda.
import { inflateRawSync } from "node:zlib";
import { extractPdfText } from "@/server/pdf/extract";
import { inspectPdf } from "@/server/pdf/inspect";

export const MAX_PROTOCOL_BYTES = 4 * 1024 * 1024; // límite de las funciones de Netlify (~6 MB con codificación)
export const MAX_PROTOCOL_CHARS = 120_000;
const MAX_DOCX_XML_BYTES = 30 * 1024 * 1024;

export type ProtocolResult = { ok: true; text: string } | { ok: false; message: string };

const tidy = (t: string) => t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_PROTOCOL_CHARS);

export async function extractProtocolText(bytes: Uint8Array, fileName: string, maxPages = 80): Promise<ProtocolResult> {
  if (bytes.byteLength === 0) return { ok: false, message: "El archivo está vacío." };
  if (bytes.byteLength > MAX_PROTOCOL_BYTES) return { ok: false, message: "El protocolo supera 4 MB. Sube una versión sin imágenes o solo el texto." };
  const head = Buffer.from(bytes.subarray(0, 8)).toString("latin1");

  if (head.startsWith("%PDF-") || Buffer.from(bytes.subarray(0, 1024)).toString("latin1").includes("%PDF-")) {
    const inspection = await inspectPdf(bytes, { maxPages });
    if (!inspection.ok) return { ok: false, message: `El PDF fue rechazado: ${inspection.message}` };
    const pdf = await extractPdfText(bytes);
    const text = tidy(pdf.pages.join("\n\n"));
    return text.length >= 200 ? { ok: true, text } : { ok: false, message: "No se pudo leer texto del PDF (¿es una imagen escaneada?)." };
  }

  if (head.startsWith("PK\u0003\u0004")) {
    if (!/\.docx$/i.test(fileName)) return { ok: false, message: "Solo se aceptan archivos PDF o Word (.docx)." };
    const xml = readZipEntry(bytes, "word/document.xml");
    if (!xml) return { ok: false, message: "El archivo Word no se pudo leer. Guárdalo de nuevo como .docx o expórtalo a PDF." };
    const text = tidy(docxXmlToText(xml));
    return text.length >= 200 ? { ok: true, text } : { ok: false, message: "El documento Word casi no tiene texto." };
  }

  return { ok: false, message: "Solo se aceptan archivos PDF o Word (.docx)." };
}

/** Texto de un document.xml de Word: párrafos y tabulaciones; se ignora el formato. */
export function docxXmlToText(xml: string): string {
  return xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

/**
 * Lector ZIP mínimo (directorio central) para extraer una entrada.
 * Admite "stored" (0) y "deflate" (8); límite de tamaño descomprimido.
 */
export function readZipEntry(bytes: Uint8Array, name: string): string | null {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Fin del directorio central: firma 0x06054b50 en los últimos 64 KB.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const entryName = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (entryName !== name) continue;
    if (size > MAX_DOCX_XML_BYTES || local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) return null;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + compSize);
    try {
      if (method === 0) return data.toString("utf8");
      if (method === 8) return inflateRawSync(data, { maxOutputLength: MAX_DOCX_XML_BYTES }).toString("utf8");
    } catch {
      return null;
    }
    return null;
  }
  return null;
}
