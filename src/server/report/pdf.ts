// ReportService (2/3): PDF con pdf-lib (JavaScript puro, sin navegador).
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { Block, ReportModel } from "./model";

// Las fuentes estándar de PDF solo codifican WinAnsi: se transliteran los
// caracteres que no existen (≥, κ, etc.) para no romper la exportación.
const WINANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const TRANSLIT: Record<string, string> = { "≥": ">=", "≤": "<=", "≠": "!=", "→": "->", "←": "<-", "κ": "kappa", "α": "alpha", "β": "beta", "χ": "chi", "Δ": "Delta", "δ": "delta", "σ": "sigma", "×": "x", "−": "-", "‐": "-", "‑": "-", "…": "...", " ": " " };

export function toWinAnsi(text: string): string {
  let out = "";
  for (const ch of text.replace(/[\r\t]/g, " ")) {
    const code = ch.codePointAt(0)!;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WINANSI_EXTRA.has(ch)) out += ch;
    else if (TRANSLIT[ch]) out += TRANSLIT[ch];
    else if (ch === "\n") out += "\n";
    else {
      const base = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
      out += /^[\x20-\x7e]+$/.test(base) ? base : "?";
    }
  }
  return out;
}

const A4 = { w: 595.28, h: 841.89 };
const M = 56;
const BRAND = rgb(0.09, 0.25, 0.43);
const INK = rgb(0.06, 0.11, 0.18);
const MUTED = rgb(0.36, 0.42, 0.5);
const LINE = rgb(0.89, 0.91, 0.94);
const BANNER: Record<ReportModel["banner"]["kind"], [ReturnType<typeof rgb>, ReturnType<typeof rgb>]> = {
  sample: [rgb(0.95, 0.93, 0.99), rgb(0.43, 0.29, 0.77)],
  no_ai: [rgb(0.99, 0.95, 0.89), rgb(0.66, 0.4, 0.04)],
  ai: [rgb(0.93, 0.96, 0.98), rgb(0.11, 0.31, 0.54)],
};

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of toWinAnsi(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      // Palabra más ancha que la columna (URL larga): se corta.
      let w = word;
      while (font.widthOfTextAtSize(w, size) > width) {
        let i = w.length;
        while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > width) i--;
        lines.push(w.slice(0, i));
        w = w.slice(i);
      }
      line = w;
    }
    lines.push(line);
  }
  return lines;
}

export async function renderPdf(model: ReportModel): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(`SCI·VALID report — ${model.title}`));
  doc.setProducer("SCI·VALID AI");
  doc.setCreationDate(new Date(model.generatedAt));
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const width = A4.w - 2 * M;

  let page!: PDFPage;
  let y = 0;
  const newPage = () => {
    page = doc.addPage([A4.w, A4.h]);
    y = A4.h - M;
  };
  const ensure = (h: number) => {
    if (y - h < M + 24) newPage();
  };
  const text = (t: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; w?: number; gap?: number } = {}) => {
    const size = opts.size ?? 10;
    const font = opts.font ?? reg;
    for (const l of wrap(t, font, size, opts.w ?? width)) {
      ensure(size + 4);
      page.drawText(l, { x: opts.x ?? M, y: y - size, size, font, color: opts.color ?? INK });
      y -= size + (opts.gap ?? 4);
    }
  };

  newPage();
  // Cabecera
  page.drawRectangle({ x: 0, y: A4.h - 6, width: A4.w, height: 6, color: BRAND });
  text("SCI·VALID REPORT", { size: 9, font: bold, color: BRAND });
  y -= 4;
  text(model.title, { size: 16, font: bold, gap: 6 });
  text(model.subtitle, { size: 9, color: MUTED });
  y -= 8;
  // Aviso según el modo
  const bannerLines = wrap(model.banner.text, bold, 9.5, width - 20);
  const bh = bannerLines.length * 13 + 12;
  ensure(bh);
  const [bg, fg] = BANNER[model.banner.kind];
  page.drawRectangle({ x: M, y: y - bh, width, height: bh, color: bg });
  y -= 8;
  for (const l of bannerLines) {
    page.drawText(l, { x: M + 10, y: y - 9.5, size: 9.5, font: bold, color: fg });
    y -= 13;
  }
  y -= 14;

  const drawBlock = (b: Block) => {
    switch (b.kind) {
      case "paragraph":
        text(b.text);
        y -= 4;
        break;
      case "note":
        text(b.text, { size: 9, color: MUTED });
        y -= 4;
        break;
      case "list":
        for (const item of b.items) {
          const lines = wrap(item, reg, 9.5, width - 14);
          lines.forEach((l, i) => {
            ensure(14);
            if (i === 0) page.drawText("•", { x: M + 2, y: y - 9.5, size: 9.5, font: reg, color: BRAND });
            page.drawText(l, { x: M + 14, y: y - 9.5, size: 9.5, font: reg, color: INK });
            y -= 13.5;
          });
          y -= 2;
        }
        y -= 4;
        break;
      case "kv":
        for (const [k, v] of b.rows) {
          const kl = wrap(k, bold, 9, width * 0.32 - 8);
          const vl = wrap(v, reg, 9.5, width * 0.68);
          const h = Math.max(kl.length, vl.length) * 13 + 6;
          ensure(h);
          kl.forEach((l, i) => page.drawText(l, { x: M, y: y - 9.5 - i * 13, size: 9, font: bold, color: MUTED }));
          vl.forEach((l, i) => page.drawText(l, { x: M + width * 0.32, y: y - 9.5 - i * 13, size: 9.5, font: reg, color: INK }));
          y -= h;
          page.drawLine({ start: { x: M, y: y + 3 }, end: { x: M + width, y: y + 3 }, thickness: 0.5, color: LINE });
        }
        y -= 6;
        break;
      case "table": {
        const cols = b.widths.map((w) => w * width);
        const row = (cells: string[], header: boolean) => {
          const font = header ? bold : reg;
          const size = header ? 8.5 : 8.5;
          const wrapped = cells.map((c, i) => wrap(c, font, size, cols[i]! - 8));
          const h = Math.max(...wrapped.map((w) => w.length)) * 11.5 + 8;
          ensure(h);
          if (header) page.drawRectangle({ x: M, y: y - h, width, height: h, color: rgb(0.96, 0.97, 0.98) });
          let x = M;
          wrapped.forEach((lines, i) => {
            lines.forEach((l, j) => page.drawText(l, { x: x + 4, y: y - 4 - size - j * 11.5, size, font, color: header ? MUTED : INK }));
            x += cols[i]!;
          });
          y -= h;
          page.drawLine({ start: { x: M, y }, end: { x: M + width, y }, thickness: 0.5, color: LINE });
        };
        row(b.head, true);
        b.rows.forEach((r) => row(r, false));
        y -= 10;
        break;
      }
    }
  };

  for (const s of model.sections) {
    ensure(40);
    text(`${s.number}. ${s.title}`, { size: 12, font: bold, color: BRAND, gap: 6 });
    s.blocks.forEach(drawBlock);
    y -= 6;
  }

  // Pie en cada página
  const pages = doc.getPages();
  const generated = new Date(model.generatedAt).toISOString().slice(0, 10);
  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: M - 4 }, end: { x: A4.w - M, y: M - 4 }, thickness: 0.5, color: LINE });
    pg.drawText(toWinAnsi(`${model.disclaimer} Generated ${generated}.`), { x: M, y: M - 18, size: 7.5, font: reg, color: MUTED });
    const label = `${i + 1} / ${pages.length}`;
    pg.drawText(label, { x: A4.w - M - reg.widthOfTextAtSize(label, 7.5), y: M - 18, size: 7.5, font: reg, color: MUTED });
    if (model.banner.kind === "sample") {
      pg.drawText("DEMO DATA", { x: A4.w - M - bold.widthOfTextAtSize("DEMO DATA", 8), y: A4.h - 24, size: 8, font: bold, color: BANNER.sample[1] });
    }
  });

  return doc.save();
}
