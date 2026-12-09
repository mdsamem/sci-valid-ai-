import { z } from "zod";

export const zScore = z.number().int().min(0).max(100).nullable();
export const zText = (max: number) => z.string().trim().min(1).max(max);
export const zFinding = z.object({
  type: z.enum(["STRENGTH", "LIMITATION", "CRITICAL_CONCERN"]),
  severity: z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL"]),
  title: zText(200),
  description: zText(800),
  quote: z.string().max(400).nullable(),
});
export const zTraffic = z.enum(["GREEN", "AMBER", "RED", "NOT_ASSESSABLE"]);
