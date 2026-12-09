import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDeps } from "@/server/container";
import { isSecure } from "@/server/handlers/deps";
import { sessionCookieName, validateSession, type ValidSession } from "./session";

/** Usuario de la petición actual (Server Components). Memorizado por petición. */
export const getCurrentUser = cache(async (): Promise<ValidSession["user"] | null> => {
  const d = getDeps();
  const token = (await cookies()).get(sessionCookieName(isSecure(d.env)))?.value;
  const session = await validateSession({ sessions: d.repos.sessions, users: d.repos.users }, token);
  return session?.user ?? null;
});

/** Segunda línea de defensa tras el middleware: valida la sesión de verdad. */
export async function requireUser(nextPath?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  return user;
}
