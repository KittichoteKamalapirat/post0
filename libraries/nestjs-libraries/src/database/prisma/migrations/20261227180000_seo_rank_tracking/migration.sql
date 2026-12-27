-- AlterTable
ALTER TABLE "SeoLookup" ADD COLUMN     "reportDue" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trackerId" TEXT;

-- CreateTable
CREATE TABLE "SeoRankTracker" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "keywords" TEXT[],
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "pausedReason" TEXT,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SeoRankTracker_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoRankTracker_organizationId_idx" ON "SeoRankTracker"("organizationId");

-- CreateIndex
CREATE INDEX "SeoRankTracker_nextRunAt_idx" ON "SeoRankTracker"("nextRunAt");

-- CreateIndex
CREATE INDEX "SeoLookup_trackerId_idx" ON "SeoLookup"("trackerId");

-- AddForeignKey
ALTER TABLE "SeoLookup" ADD CONSTRAINT "SeoLookup_trackerId_fkey" FOREIGN KEY ("trackerId") REFERENCES "SeoRankTracker"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeoRankTracker" ADD CONSTRAINT "SeoRankTracker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
