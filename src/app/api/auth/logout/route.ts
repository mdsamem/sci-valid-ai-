import { getDeps } from "@/server/container";
import { logoutHandler } from "@/server/handlers/auth";

export const runtime = "nodejs";

export const POST = (req: Request) => logoutHandler(getDeps())(req);
