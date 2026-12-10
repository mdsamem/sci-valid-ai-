import { getDeps } from "@/server/container";
import { createThesisHandler } from "@/server/handlers/thesis";

export const runtime = "nodejs";
export const maxDuration = 60; // lectura del protocolo

export const POST = (req: Request) => createThesisHandler(getDeps())(req);
