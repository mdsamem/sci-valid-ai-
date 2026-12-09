import { getDeps } from "@/server/container";
import { lookupHandler } from "@/server/handlers/lookup";

export const runtime = "nodejs";

export const POST = (req: Request) => lookupHandler(getDeps())(req);
