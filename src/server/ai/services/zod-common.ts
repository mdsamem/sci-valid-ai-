import { z } from "zod";

export const zScore = z.number().int().min(0).max(100).nullable();
/**
 * Los límites de longitud son una guía de estilo, no de validez: un texto algo
 * más largo no es un error científico, y rechazarlo detenía el análisis
 * entero (Claude tiende a redactar más que otros modelos). Se tolera hasta
 * 3× la longitud orientativa; más allá se considera una salida desbocada.
 */
export const LENGTH_TOLERANCE = 3;
export const zText = (max: number) => z.string().trim().min(1).max(max * LENGTH_TOLERANCE);
/** Texto opcional (anulable) con la misma tolerancia. */
export const zOptText = (max: number) => z.string().max(max * LENGTH_TOLERANCE).nullable();
export const zFinding = z.object({
  type: z.enum(["STRENGTH", "LIMITATION", "CRITICAL_CONCERN"]),
  severity: z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL"]),
  title: zText(200),
  description: zText(800),
  quote: zOptText(400),
});
export const zTraffic = z.enum(["GREEN", "AMBER", "RED", "NOT_ASSESSABLE"]);
