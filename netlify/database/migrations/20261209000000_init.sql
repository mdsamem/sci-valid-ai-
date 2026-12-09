-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AnalysisMode" AS ENUM ('REAL', 'DEMO');

-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StepKey" AS ENUM ('READING_PAPER', 'IDENTIFYING_DESIGN', 'EXTRACTING_METHODOLOGY', 'EVALUATING_STATISTICS', 'DETECTING_BIAS', 'EVALUATING_CONCLUSIONS', 'ASSESSING_RELEVANCE', 'GENERATING_REPORT');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'SKIPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "DataProvenance" AS ENUM ('PDF_TEXT', 'HEURISTIC', 'LLM', 'EXTERNAL_API', 'USER_INPUT', 'DEMO_FIXTURE');

-- CreateEnum
CREATE TYPE "StudyDesign" AS ENUM ('RANDOMIZED_CONTROLLED_TRIAL', 'NON_RANDOMIZED_TRIAL', 'PROSPECTIVE_COHORT', 'RETROSPECTIVE_COHORT', 'CASE_CONTROL', 'CROSS_SECTIONAL', 'DIAGNOSTIC_ACCURACY', 'PROGNOSTIC_MODEL', 'CASE_SERIES', 'CASE_REPORT', 'SYSTEMATIC_REVIEW', 'META_ANALYSIS', 'NARRATIVE_REVIEW', 'GUIDELINE', 'LABORATORY_VALIDATION', 'BASIC_SCIENCE', 'OTHER', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "FindingType" AS ENUM ('STRENGTH', 'LIMITATION', 'CRITICAL_CONCERN');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "TrafficLight" AS ENUM ('GREEN', 'AMBER', 'RED', 'NOT_ASSESSABLE');

-- CreateEnum
CREATE TYPE "ClaimAssessment" AS ENUM ('SUPPORTED', 'PARTIALLY_SUPPORTED', 'NOT_SUPPORTED', 'NOT_ASSESSABLE');

-- CreateEnum
CREATE TYPE "ConfidenceLevel" AS ENUM ('HIGH', 'MODERATE', 'LOW', 'VERY_LOW');

-- CreateEnum
CREATE TYPE "ReferenceSource" AS ENUM ('PUBMED', 'EUROPE_PMC', 'CROSSREF', 'CLINICALTRIALS_GOV', 'GUIDELINE', 'PAPER_BIBLIOGRAPHY', 'OTHER');

-- CreateEnum
CREATE TYPE "ExportFormat" AS ENUM ('PDF', 'DOCX');

-- CreateEnum
CREATE TYPE "ExportStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" TIMESTAMP(3),
    "passwordHash" TEXT,
    "image" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "institution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "specialties" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "specialties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "papers" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT,
    "authors" TEXT[],
    "journal" TEXT,
    "year" INTEGER,
    "doi" TEXT,
    "pmid" TEXT,
    "abstract" TEXT,
    "studyType" "StudyDesign" NOT NULL DEFAULT 'UNKNOWN',
    "specialtyId" TEXT,
    "metadataProvenance" "DataProvenance" NOT NULL DEFAULT 'PDF_TEXT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_files" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "pageCount" INTEGER,
    "extractedText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analyses" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "AnalysisMode" NOT NULL,
    "status" "AnalysisStatus" NOT NULL DEFAULT 'QUEUED',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "overallScore" INTEGER,
    "methodologyScore" INTEGER,
    "statisticsScore" INTEGER,
    "biasScore" INTEGER,
    "internalValidityScore" INTEGER,
    "externalValidityScore" INTEGER,
    "originalityScore" INTEGER,
    "clinicalRelevanceScore" INTEGER,
    "globalRelevanceScore" INTEGER,
    "evidenceLevel" TEXT,
    "trustLevel" "ConfidenceLevel",
    "finalAssessment" TEXT,
    "trustSummary" JSONB,
    "extractionSummary" JSONB,
    "designClassification" JSONB,
    "modelProvider" TEXT,
    "modelName" TEXT,
    "pipelineVersion" TEXT NOT NULL,
    "scoringVersion" TEXT NOT NULL,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseUntil" TIMESTAMP(3),

    CONSTRAINT "analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analysis_steps" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "key" "StepKey" NOT NULL,
    "order" INTEGER NOT NULL,
    "status" "StepStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "analysis_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "findings" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "type" "FindingType" NOT NULL,
    "severity" "Severity" NOT NULL,
    "category" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "evidenceQuote" TEXT,
    "pageNumber" INTEGER,
    "provenance" "DataProvenance" NOT NULL,

    CONSTRAINT "findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claims" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "claimText" TEXT NOT NULL,
    "evidenceText" TEXT,
    "assessment" "ClaimAssessment" NOT NULL,
    "rationale" TEXT,
    "pageNumber" INTEGER,
    "provenance" "DataProvenance" NOT NULL,

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statistical_items" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "reported" TEXT,
    "assessment" "TrafficLight" NOT NULL,
    "explanation" TEXT NOT NULL,
    "provenance" "DataProvenance" NOT NULL,

    CONSTRAINT "statistical_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bias_assessments" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isStudySpecific" BOOLEAN NOT NULL DEFAULT false,
    "judgement" "TrafficLight" NOT NULL,
    "explanation" TEXT NOT NULL,
    "provenance" "DataProvenance" NOT NULL,

    CONSTRAINT "bias_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relevance_assessments" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "globalImpactScore" INTEGER,
    "novelty" INTEGER,
    "clinicalRelevance" INTEGER,
    "internationalRelevance" INTEGER,
    "practiceChangingPotential" INTEGER,
    "consistencyWithEvidence" INTEGER,
    "narrative" TEXT,
    "provenance" "DataProvenance" NOT NULL,

    CONSTRAINT "relevance_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "specialty_reviews" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "specialtySlug" TEXT NOT NULL,
    "schemaVersion" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "provenance" "DataProvenance" NOT NULL,

    CONSTRAINT "specialty_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "references" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "citation" TEXT NOT NULL,
    "source" "ReferenceSource" NOT NULL,
    "doi" TEXT,
    "pmid" TEXT,
    "url" TEXT,
    "usage" TEXT,
    "note" TEXT,
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_exports" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "format" "ExportFormat" NOT NULL,
    "status" "ExportStatus" NOT NULL DEFAULT 'PENDING',
    "storageKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "literature_cache" (
    "id" TEXT NOT NULL,
    "source" "ReferenceSource" NOT NULL,
    "queryKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "literature_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "reset_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_providerAccountId_key" ON "accounts"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "specialties_slug_key" ON "specialties"("slug");

-- CreateIndex
CREATE INDEX "papers_userId_createdAt_idx" ON "papers"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "papers_userId_doi_idx" ON "papers"("userId", "doi");

-- CreateIndex
CREATE UNIQUE INDEX "paper_files_paperId_key" ON "paper_files"("paperId");

-- CreateIndex
CREATE INDEX "paper_files_sha256_idx" ON "paper_files"("sha256");

-- CreateIndex
CREATE INDEX "analyses_userId_createdAt_idx" ON "analyses"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "analyses_userId_overallScore_idx" ON "analyses"("userId", "overallScore");

-- CreateIndex
CREATE INDEX "analyses_userId_status_idx" ON "analyses"("userId", "status");

-- CreateIndex
CREATE INDEX "analyses_paperId_idx" ON "analyses"("paperId");

-- CreateIndex
CREATE UNIQUE INDEX "analysis_steps_analysisId_key_key" ON "analysis_steps"("analysisId", "key");

-- CreateIndex
CREATE INDEX "findings_analysisId_type_idx" ON "findings"("analysisId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "statistical_items_analysisId_key_key" ON "statistical_items"("analysisId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "bias_assessments_analysisId_domain_key" ON "bias_assessments"("analysisId", "domain");

-- CreateIndex
CREATE UNIQUE INDEX "relevance_assessments_analysisId_key" ON "relevance_assessments"("analysisId");

-- CreateIndex
CREATE UNIQUE INDEX "specialty_reviews_analysisId_key" ON "specialty_reviews"("analysisId");

-- CreateIndex
CREATE INDEX "references_analysisId_idx" ON "references"("analysisId");

-- CreateIndex
CREATE UNIQUE INDEX "literature_cache_source_queryKey_key" ON "literature_cache"("source", "queryKey");

-- CreateIndex
CREATE INDEX "rate_limit_buckets_reset_at_idx" ON "rate_limit_buckets"("reset_at");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "papers" ADD CONSTRAINT "papers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "papers" ADD CONSTRAINT "papers_specialtyId_fkey" FOREIGN KEY ("specialtyId") REFERENCES "specialties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_files" ADD CONSTRAINT "paper_files_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_steps" ADD CONSTRAINT "analysis_steps_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statistical_items" ADD CONSTRAINT "statistical_items_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bias_assessments" ADD CONSTRAINT "bias_assessments_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relevance_assessments" ADD CONSTRAINT "relevance_assessments_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "specialty_reviews" ADD CONSTRAINT "specialty_reviews_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "references" ADD CONSTRAINT "references_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_exports" ADD CONSTRAINT "report_exports_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

