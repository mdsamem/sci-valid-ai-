// Mismo contrato contra PostgreSQL real. Requiere una base de PRUEBAS migrada:
//   TEST_DATABASE_URL=postgresql://…/scivalid_test npx prisma migrate deploy
//   TEST_DATABASE_URL=… npm run test:integration
// Cada usuario de prueba es nuevo, así que no hace falta vaciar tablas.
import { PrismaClient } from "@prisma/client";
import { afterAll, describe, it } from "vitest";
import { createPrismaRepositories } from "@/server/repositories/prisma";
import { repositoryContract } from "../contract/repositories";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  describe("contrato de repositorios — PostgreSQL", () => {
    it.skip("TEST_DATABASE_URL no definido", () => {});
  });
} else {
  if (!/test/i.test(url)) throw new Error("TEST_DATABASE_URL must point to a database whose name contains 'test'.");
  const db = new PrismaClient({ datasources: { db: { url } } });
  afterAll(() => db.$disconnect());
  repositoryContract("PostgreSQL", async () => createPrismaRepositories(db));
}
