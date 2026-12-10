-- CreateTable
CREATE TABLE "thesis_projects" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "evaluationId" TEXT,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "thesis_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thesis_drafts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "text" TEXT,
    "notes" JSONB,
    "errorMessage" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "thesis_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "thesis_projects_userId_updatedAt_idx" ON "thesis_projects"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "thesis_drafts_projectId_createdAt_idx" ON "thesis_drafts"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "thesis_projects" ADD CONSTRAINT "thesis_projects_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thesis_drafts" ADD CONSTRAINT "thesis_drafts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "thesis_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thesis_drafts" ADD CONSTRAINT "thesis_drafts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
