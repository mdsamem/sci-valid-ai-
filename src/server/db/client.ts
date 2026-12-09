import "server-only";
import { PrismaClient } from "@prisma/client";
import { databaseUrl } from "./url";

// Un solo cliente por proceso (en desarrollo, el hot reload crearía muchos).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const url = databaseUrl();
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(url ? { datasourceUrl: url } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
