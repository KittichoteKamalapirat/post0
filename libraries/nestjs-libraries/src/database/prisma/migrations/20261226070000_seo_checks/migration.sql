-- CreateTable
CREATE TABLE "SeoCheck" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "competitors" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "credits" INTEGER NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SeoCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAnswer" (
    "id" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "taskId" TEXT,
    "cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "answer" TEXT,
    "citations" TEXT,
    "brands" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoCheck_organizationId_createdAt_idx" ON "SeoCheck"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "SeoAnswer_checkId_idx" ON "SeoAnswer"("checkId");

-- AddForeignKey
ALTER TABLE "SeoCheck" ADD CONSTRAINT "SeoCheck_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeoAnswer" ADD CONSTRAINT "SeoAnswer_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "SeoCheck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
