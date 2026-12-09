import { getDeps } from "@/server/container";
import { loginHandler } from "@/server/handlers/auth";

export const runtime = "nodejs";

export const POST = (req: Request) => loginHandler(getDeps())(req);
