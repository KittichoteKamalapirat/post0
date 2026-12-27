-- AlterTable
ALTER TABLE "SeoCheck" ADD COLUMN     "trackerId" TEXT;

-- CreateTable
CREATE TABLE "SeoTracker" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "competitors" TEXT NOT NULL,
    "questions" TEXT[],
    "engines" TEXT[],
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "pausedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SeoTracker_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoTracker_organizationId_idx" ON "SeoTracker"("organizationId");

-- CreateIndex
CREATE INDEX "SeoTracker_nextRunAt_idx" ON "SeoTracker"("nextRunAt");

-- CreateIndex
CREATE INDEX "SeoCheck_trackerId_idx" ON "SeoCheck"("trackerId");

-- AddForeignKey
ALTER TABLE "SeoCheck" ADD CONSTRAINT "SeoCheck_trackerId_fkey" FOREIGN KEY ("trackerId") REFERENCES "SeoTracker"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeoTracker" ADD CONSTRAINT "SeoTracker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
