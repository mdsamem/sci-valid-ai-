import { z } from "zod";

// Mismos esquemas en cliente y servidor (Fase 4 los reutiliza en las acciones).

const email = z.string().trim().min(1, "Email is required.").email("Enter a valid email address.").max(254);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required."),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").max(120),
    email,
    institution: z.string().trim().max(160).optional().or(z.literal("")),
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(128)
      .regex(/[a-z]/i, "Include at least one letter.")
      .regex(/\d/, "Include at least one number."),
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the terms to continue." }) }),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;

/** Convierte un error de Zod en { campo: primer mensaje }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Lo que recibe POST /api/register (sin confirmación ni casilla, que son de UI). */
export const registerApiSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: email.transform((e) => e.toLowerCase()),
  institution: z.string().trim().max(160).optional().transform((v) => (v ? v : null)),
  password: z.string().min(10).max(128).regex(/[a-z]/i).regex(/\d/),
});

export const loginApiSchema = z.object({
  email: email.transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(128),
});
