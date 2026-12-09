import { describe, expect, it } from "vitest";
import { fieldErrors, registerSchema } from "@/lib/validation/auth";
import { checkPdfMeta, checkPdfSignature } from "@/lib/validation/upload";

const enc = (s: string) => new TextEncoder().encode(s);

describe("validación de PDF", () => {
  it("rechaza tipo, vacío y tamaño", () => {
    expect(checkPdfMeta({ name: "a.docx", size: 10, type: "application/msword" })).toMatchObject({ ok: false, code: "type" });
    expect(checkPdfMeta({ name: "a.pdf", size: 0, type: "application/pdf" })).toMatchObject({ ok: false, code: "empty" });
    expect(checkPdfMeta({ name: "a.pdf", size: 26 * 1024 * 1024, type: "application/pdf" }, 25)).toMatchObject({ ok: false, code: "size" });
    expect(checkPdfMeta({ name: "A.PDF", size: 1000, type: "" })).toEqual({ ok: true });
  });
  it("exige la firma %PDF-", () => {
    expect(checkPdfSignature(enc("%PDF-1.7\n..."))).toEqual({ ok: true });
    expect(checkPdfSignature(enc("\n\n%PDF-1.4"))).toEqual({ ok: true });
    expect(checkPdfSignature(enc("PK\u0003\u0004 renamed zip"))).toMatchObject({ ok: false, code: "signature" });
  });
});

describe("registro", () => {
  const base = { name: "Dra. Ana Ruiz", email: "ana@example.org", institution: "", password: "patologia2026", confirmPassword: "patologia2026", acceptTerms: true };
  it("acepta datos válidos", () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
  });
  it("informa contraseñas distintas, débiles y términos no aceptados", () => {
    const r = registerSchema.safeParse({ ...base, password: "short", confirmPassword: "other", acceptTerms: false });
    expect(r.success).toBe(false);
    if (!r.success) {
      const e = fieldErrors(r.error);
      expect(e.password).toBe("Use at least 10 characters.");
      expect(e.acceptTerms).toBe("You must accept the terms to continue.");
    }
  });
});
