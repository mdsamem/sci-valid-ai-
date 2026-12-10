import { getDeps } from "@/server/container";
import { deleteProjectHandler, getProjectHandler, saveProjectHandler } from "@/server/handlers/thesis-writer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = async (req: Request, { params }: Ctx) => getProjectHandler(getDeps())(req, (await params).id);
export const PUT = async (req: Request, { params }: Ctx) => saveProjectHandler(getDeps())(req, (await params).id);
export const DELETE = async (req: Request, { params }: Ctx) => deleteProjectHandler(getDeps())(req, (await params).id);
