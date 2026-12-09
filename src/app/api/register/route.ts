import { getDeps } from "@/server/container";
import { registerHandler } from "@/server/handlers/auth";

export const runtime = "nodejs";

export const POST = (req: Request) => registerHandler(getDeps())(req);
