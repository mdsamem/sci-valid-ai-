// Seed: catálogo de especialidades y, opcionalmente, una cuenta de
// desarrollo con los registros de EJEMPLO (isSample = true, DEMO_FIXTURE).
//
//   npm run db:seed                                   → solo catálogo
//   SEED_DEMO_EMAIL=dev@example.org SEED_DEMO_PASSWORD=... npm run db:seed
//
// Idempotente: se puede ejecutar varias veces.

import { PrismaClient } from "@prisma/client";
import { DEMO_ANALYSES } from "@/demo/fixtures";
import { hashPassword } from "@/server/auth/password";
import { createPrismaRepositories } from "@/server/repositories/prisma";
import { SPECIALTIES } from "@/specialties/registry";
import { ANALYSIS_STEPS } from "@/types/analysis";

const db = new PrismaClient();

async function main() {
  for (const s of SPECIALTIES) {
    await db.specialty.upsert({ where: { slug: s.slug }, update: { name: s.name }, create: { slug: s.slug, name: s.name } });
  }
  console.log(`Specialties: ${SPECIALTIES.map((s) => s.slug).join(", ")}`);

  const email = process.env.SEED_DEMO_EMAIL?.toLowerCase();
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!email) return;
  if (!password || password.length < 10) throw new Error("SEED_DEMO_PASSWORD must have at least 10 characters.");
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to create the demo account in production.");

  const user = await db.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "Demo account", passwordHash: await hashPassword(password) },
  });

  // Reemplaza los ejemplos anteriores de esta cuenta (borrar el artículo borra sus análisis).
  await db.paper.deleteMany({ where: { userId: user.id, analyses: { some: { isSample: true } } } });

  const repos = createPrismaRepositories(db);
  const specialty = await db.specialty.findUnique({ where: { slug: "pathology" } });

  for (const a of DEMO_ANALYSES) {
    const paper = await db.paper.create({
      data: {
        userId: user.id,
        title: a.paper.title,
        authors: a.paper.authors,
        studyType: a.paper.studyDesign,
        specialtyId: a.specialtyReview ? specialty?.id : null,
        metadataProvenance: "DEMO_FIXTURE",
      },
    });
    const analysis = await db.analysis.create({
      data: {
        paperId: paper.id,
        userId: user.id,
        mode: "DEMO",
        isSample: true,
        status: "COMPLETED",
        pipelineVersion: "sample",
        scoringVersion: "sample",
        createdAt: new Date(a.createdAt),
        completedAt: new Date(a.createdAt),
        steps: { create: ANALYSIS_STEPS.map((s, i) => ({ key: s.key, order: i + 1, status: "DONE" as const, message: "Sample record" })) },
      },
    });
    await repos.analyses.systemSaveScores(analysis.id, { scores: a.scores, overallScore: a.overallScore, evidenceLevel: a.evidenceLevel });
    await repos.analyses.systemSaveEvaluation(analysis.id, {
      trust: a.trust,
      findings: a.findings,
      claims: a.claims,
      statistics: a.statistics,
      bias: a.bias,
      relevance: a.relevance,
      specialtyReview: a.specialtyReview,
      references: a.references,
    });
  }
  console.log(`Demo account ${email}: ${DEMO_ANALYSES.length} sample analyses.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
