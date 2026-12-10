import { getDeps } from "@/server/container";
import { createProjectHandler } from "@/server/handlers/thesis-writer";

export const runtime = "nodejs";

export const POST = (req: Request) => createProjectHandler(getDeps())(req);
