-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "claimedGuestById" TEXT,
ADD COLUMN     "erasureDueAt" TIMESTAMP(3),
ADD COLUMN     "mergedIntoId" TEXT;

-- CreateIndex
CREATE INDEX "Organization_erasureDueAt_idx" ON "Organization"("erasureDueAt");

-- CreateIndex
CREATE INDEX "Organization_mergedIntoId_idx" ON "Organization"("mergedIntoId");
