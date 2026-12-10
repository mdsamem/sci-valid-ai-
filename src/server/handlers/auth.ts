// Handlers de autenticación: Request → Response estándar.
import { dummyHash, hashPassword, verifyPassword } from "@/server/auth/password";
import { createSession, invalidateSession, sessionCookieName, validateSession, type ValidSession } from "@/server/auth/session";
import { apiError, clientIp, isSameOrigin, json, readCookie, serializeCookie } from "@/server/http";
import { loginApiSchema, registerApiSchema } from "@/lib/validation/auth";
import type { OkResponse } from "@/types/api";
import { isSecure, type AppDeps } from "./deps";

const sessionDeps = (d: AppDeps) => ({ sessions: d.repos.sessions, users: d.repos.users, now: d.now });

function sessionCookie(d: AppDeps, token: string, expires: Date) {
  return serializeCookie(sessionCookieName(isSecure(d.env)), token, { expires, secure: isSecure(d.env) });
}

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get("content-type")?.includes("application/json")) return undefined;
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

const tooMany = (retryAfterSec: number) =>
  apiError(429, `Too many attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`, "rate_limited", { "Retry-After": String(retryAfterSec) });

/** Sesión actual a partir de la cookie (para handlers de API). */
export async function authenticate(req: Request, d: AppDeps): Promise<{ session: ValidSession; setCookie?: string } | null> {
  const token = readCookie(req, sessionCookieName(isSecure(d.env)));
  const session = await validateSession(sessionDeps(d), token);
  if (!session) return null;
  return { session, setCookie: session.renewed && token ? sessionCookie(d, token, session.expiresAt) : undefined };
}

export const registerHandler = (d: AppDeps) => async (req: Request) => {
  if (!isSameOrigin(req, d.env.APP_URL)) return apiError(403, "Invalid request origin.", "forbidden");
  const limited = await d.limiters.register.hit(`ip:${clientIp(req)}`);
  if (!limited.ok) return tooMany(limited.retryAfterSec);

  const parsed = registerApiSchema.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "Please check the form fields.", "validation");
  const input = parsed.data;

  if (await d.repos.users.findByEmail(input.email)) {
    return apiError(409, "An account with this email already exists. Sign in instead.", "conflict");
  }
  let user;
  try {
    // Campos explícitos: la contraseña en claro nunca debe llegar al repositorio.
    user = await d.repos.users.create({
      name: input.name,
      email: input.email,
      institution: input.institution,
      passwordHash: await hashPassword(input.password),
    });
  } catch (e) {
    // Carrera entre dos registros simultáneos con el mismo email (índice único).
    if ((e as { code?: string }).code === "P2002") return apiError(409, "An account with this email already exists. Sign in instead.", "conflict");
    throw e;
  }
  const { token, expiresAt } = await createSession(sessionDeps(d), user.id, req.headers.get("user-agent"));
  return json<OkResponse>({ ok: true }, { status: 201, headers: { "Set-Cookie": sessionCookie(d, token, expiresAt) } });
};

export const loginHandler = (d: AppDeps) => async (req: Request) => {
  if (!isSameOrigin(req, d.env.APP_URL)) return apiError(403, "Invalid request origin.", "forbidden");
  const parsed = loginApiSchema.safeParse(await readJson(req));
  if (!parsed.success) return apiError(400, "Enter your email and password.", "validation");
  const { email, password } = parsed.data;

  const key = `login:${clientIp(req)}:${email}`;
  const limited = await d.limiters.login.hit(key);
  if (!limited.ok) return tooMany(limited.retryAfterSec);

  const user = await d.repos.users.findByEmail(email);
  // Mismo coste de cómputo exista o no la cuenta.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !user.passwordHash || !valid) return apiError(401, "Incorrect email or password.", "unauthorized");

  await d.limiters.login.reset(key);
  const { token, expiresAt } = await createSession(sessionDeps(d), user.id, req.headers.get("user-agent"));
  return json<OkResponse>({ ok: true }, { headers: { "Set-Cookie": sessionCookie(d, token, expiresAt) } });
};

export const logoutHandler = (d: AppDeps) => async (req: Request) => {
  if (!isSameOrigin(req, d.env.APP_URL)) return apiError(403, "Invalid request origin.", "forbidden");
  const name = sessionCookieName(isSecure(d.env));
  await invalidateSession(sessionDeps(d), readCookie(req, name));
  return json<OkResponse>({ ok: true }, { headers: { "Set-Cookie": serializeCookie(name, "", { maxAge: 0, secure: isSecure(d.env) }) } });
};
