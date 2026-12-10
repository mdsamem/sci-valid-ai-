// Escaneo propio de PDFs, independiente de la versión de pdf.js.
// En pdfjs-dist 6.5 getJSActions dejó de detectar JavaScript dentro de
// flujos de objetos comprimidos (js-objstream.pdf); este escaneo lo cubre.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { scanPdfBytes } from "@/server/pdf/inspect";

const FIX = path.resolve(process.env.FIXTURES_DIR ?? "tests/fixtures");
const read = (f: string) => new Uint8Array(readFileSync(path.join(FIX, f)));

/** PDF mínimo con un flujo de objetos comprimido que contiene `inner`. */
function objStmPdf(inner: string, opts: { lengthRef?: boolean; filter?: string } = {}) {
  const data = deflateSync(Buffer.from(`1 0 ${inner}`, "latin1"));
  const len = opts.lengthRef ? "9 0 R" : String(data.byteLength);
  const head = Buffer.from(`%PDF-1.7\n5 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter ${opts.filter ?? "/FlateDecode"} /Length ${len} >>\nstream\n`, "latin1");
  const tail = Buffer.from(`\nendstream\nendobj\n9 0 obj\n${data.byteLength}\nendobj\n%%EOF\n`, "latin1");
  return new Uint8Array(Buffer.concat([head, data, tail]));
}

describe("escaneo de PDF sin pdf.js", () => {
  it("detecta JavaScript dentro de un flujo de objetos comprimido (fixture real)", () => {
    expect(scanPdfBytes(read("js-objstream.pdf"))).toBe("javascript");
    expect(scanPdfBytes(read("js.pdf"))).toBe("javascript");
  });

  it("no rechaza los PDF legítimos de las pruebas", () => {
    expect(scanPdfBytes(read("ok.pdf"))).toBeNull();
    for (const f of readdirSync(path.join(FIX, "papers")).filter((n) => n.endsWith(".pdf"))) {
      expect(scanPdfBytes(read(`papers/${f}`))).toBeNull();
    }
  });

  it("detecta /JS, /Launch y /EmbeddedFiles comprimidos, también con /Length indirecto", () => {
    expect(scanPdfBytes(objStmPdf("<< /S /JavaScript /JS (app.alert(1)) >>"))).toBe("javascript");
    expect(scanPdfBytes(objStmPdf("<< /S /Launch /F (calc.exe) >>", { lengthRef: true }))).toBe("launch_action");
    expect(scanPdfBytes(objStmPdf("<< /Names << /EmbeddedFiles 3 0 R >> >>"))).toBe("embedded_files");
    expect(scanPdfBytes(objStmPdf("<< /Type /Font /BaseFont /Helvetica >>"))).toBeNull();
  });

  it("rechaza lo que no puede revisar: filtros desconocidos o datos corruptos", () => {
    expect(scanPdfBytes(objStmPdf("<< /JS (x) >>", { filter: "[/ASCII85Decode /FlateDecode]" }))).toBe("corrupt");
    const broken = objStmPdf("<< /Type /Font >>");
    broken.fill(0x41, 90, 110); // daña el flujo comprimido
    expect(scanPdfBytes(broken)).toBe("corrupt");
  });

  it("limita la descompresión (bomba zip)", () => {
    const bomb = deflateSync(Buffer.alloc(80 * 1024 * 1024, 0x20));
    const head = Buffer.from(`%PDF-1.7\n5 0 obj\n<< /Type /ObjStm /Filter /FlateDecode /Length ${bomb.byteLength} >>\nstream\n`, "latin1");
    const pdf = new Uint8Array(Buffer.concat([head, bomb, Buffer.from("\nendstream\nendobj\n")]));
    expect(scanPdfBytes(pdf)).toBe("corrupt");
  });
});
