import "server-only";

// Extracción de texto con pdf.js, conservando página y tamaño de letra de
// cada línea. Se respeta el orden del flujo del PDF (no se reordena por
// coordenadas): así las maquetas a dos columnas no se mezclan línea a línea.

export interface PdfLine {
  text: string;
  page: number; // 1-based
  /** Tamaño de letra aproximado (pt). Sirve para encontrar el título. */
  size: number;
  /** Posición vertical relativa (0 = arriba, 1 = abajo). */
  top: number;
}

export interface PdfText {
  lines: PdfLine[];
  pages: string[];
  pageCount: number;
  metadataTitle: string | null;
}

interface Item {
  str: string;
  transform: number[];
  height: number;
  hasEOL?: boolean;
}

export async function extractPdfText(bytes: Uint8Array): Promise<PdfText> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), enableXfa: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    const lines: PdfLine[] = [];
    const pages: string[] = [];

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const viewHeight = page.getViewport({ scale: 1 }).height;
      const content = await page.getTextContent();
      const pageLines: PdfLine[] = [];
      let current: { parts: string[]; size: number; y: number } | null = null;

      const flush = () => {
        if (!current) return;
        const text = current.parts.join("").replace(/\s+/g, " ").trim();
        if (text) pageLines.push({ text, page: p, size: Math.round(current.size * 10) / 10, top: 1 - current.y / viewHeight });
        current = null;
      };

      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const it = raw as Item;
        const size = Math.hypot(it.transform[2] ?? 0, it.transform[3] ?? 0) || it.height;
        const y = it.transform[5] ?? 0;
        // Nueva línea si cambia claramente la altura (otra línea o columna).
        if (current && Math.abs(current.y - y) > Math.max(2, size * 0.5)) flush();
        current ??= { parts: [], size, y };
        current.parts.push(it.str);
        current.size = Math.max(current.size, size);
        if (it.hasEOL) {
          current.parts.push(" ");
          flush();
        }
      }
      flush();
      lines.push(...pageLines);
      pages.push(pageLines.map((l) => l.text).join("\n"));
      page.cleanup();
    }

    const meta = await doc.getMetadata().catch(() => null);
    const info = meta?.info as { Title?: unknown } | undefined;
    const metadataTitle = typeof info?.Title === "string" && info.Title.trim() ? info.Title.trim() : null;
    return { lines, pages, pageCount: doc.numPages, metadataTitle };
  } finally {
    await task.destroy();
  }
}
