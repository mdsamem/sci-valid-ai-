-- CreateTable
CREATE TABLE "thesis_evaluations" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "population" TEXT,
    "design" TEXT,
    "setting" TEXT,
    "expectedSample" TEXT,
    "timeframe" TEXT,
    "specialty" TEXT,
    "protocolText" TEXT,
    "protocolFileName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "errorMessage" TEXT,
    "result" JSONB,
    "overallScore" INTEGER,
    "verdict" TEXT,
    "modelProvider" TEXT,
    "modelName" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "thesis_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "thesis_evaluations_userId_createdAt_idx" ON "thesis_evaluations"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "thesis_evaluations" ADD CONSTRAINT "thesis_evaluations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
