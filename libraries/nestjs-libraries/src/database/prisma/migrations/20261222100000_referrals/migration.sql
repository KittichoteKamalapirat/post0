-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "referralCode" TEXT,
ADD COLUMN     "referralQualifiedAt" TIMESTAMP(3),
ADD COLUMN     "referredById" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Organization_referralCode_key" ON "Organization"("referralCode");

-- CreateIndex
CREATE INDEX "Organization_referredById_idx" ON "Organization"("referredById");

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
