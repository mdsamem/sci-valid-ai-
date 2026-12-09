// Token HMAC para que solo la propia app pueda invocar la función de fondo.
// La URL de una Netlify Function es pública: sin esto, cualquiera podría
// disparar análisis (y gasto en OpenAI) conociendo un id.
import { createHmac, timingSafeEqual } from "node:crypto";

export const JOB_TOKEN_MAX_AGE_SEC = 300;

export function signJobToken(secret: string, analysisId: string, ts: number): string {
  return createHmac("sha256", secret).update(`${analysisId}.${ts}`).digest("hex");
}

export function verifyJobToken(secret: string, analysisId: string, header: string | null, nowSec: number): boolean {
  if (!header) return false;
  const [tsRaw, sig] = header.split(".");
  const ts = Number(tsRaw);
  if (!Number.isInteger(ts) || !sig || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Math.abs(nowSec - ts) > JOB_TOKEN_MAX_AGE_SEC) return false;
  const expected = Buffer.from(signJobToken(secret, analysisId, ts), "hex");
  return timingSafeEqual(expected, Buffer.from(sig, "hex"));
}
