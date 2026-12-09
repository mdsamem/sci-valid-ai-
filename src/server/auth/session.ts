import { createHash, randomBytes } from "node:crypto";
import type { SessionRepository, UserRecord, UserRepository } from "@/server/repositories/types";

// Sesiones con token opaco: la cookie lleva 32 bytes aleatorios; la base de
// datos guarda solo su SHA-256, de modo que una fuga de la tabla no permite
// suplantar a nadie. Caducidad deslizante: 30 días, renovada si quedan < 15.

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RENEW_BEFORE_MS = 15 * 24 * 60 * 60 * 1000;

export const sessionCookieName = (secure: boolean) => (secure ? "__Host-scivalid_session" : "scivalid_session");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export interface SessionDeps {
  sessions: SessionRepository;
  users: UserRepository;
  now?: () => Date;
}

export async function createSession(deps: SessionDeps, userId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const now = deps.now?.() ?? new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await deps.sessions.create({ userId, tokenHash: hashToken(token), expiresAt, userAgent: userAgent?.slice(0, 300) ?? null });
  return { token, expiresAt };
}

export interface ValidSession {
  user: Pick<UserRecord, "id" | "name" | "email" | "role" | "institution">;
  sessionId: string;
  expiresAt: Date;
  /** true si se renovó: hay que reenviar la cookie con la nueva fecha. */
  renewed: boolean;
}

export async function validateSession(deps: SessionDeps, token: string | undefined | null): Promise<ValidSession | null> {
  if (!token || token.length > 100) return null;
  const session = await deps.sessions.findByTokenHash(hashToken(token));
  if (!session) return null;
  const now = deps.now?.() ?? new Date();
  if (session.expiresAt <= now) {
    await deps.sessions.delete(session.id);
    return null;
  }
  const user = await deps.users.findById(session.userId);
  if (!user) return null;
  let { expiresAt } = session;
  let renewed = false;
  if (expiresAt.getTime() - now.getTime() < RENEW_BEFORE_MS) {
    expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await deps.sessions.updateExpiry(session.id, expiresAt);
    renewed = true;
  }
  const { id, name, email, role, institution } = user;
  return { user: { id, name, email, role, institution }, sessionId: session.id, expiresAt, renewed };
}

export async function invalidateSession(deps: SessionDeps, token: string | undefined | null) {
  if (!token) return;
  const session = await deps.sessions.findByTokenHash(hashToken(token));
  if (session) await deps.sessions.delete(session.id);
}
