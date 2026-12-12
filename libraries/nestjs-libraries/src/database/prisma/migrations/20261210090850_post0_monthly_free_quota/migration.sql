-- A monthly free quota replaces the single free post per organization.
-- usedFreeQuota marks the batches created under it; the old free claim
-- carries over before its column goes.
ALTER TABLE "Post0Batch" ADD COLUMN     "usedFreeQuota" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Post0Batch" SET "usedFreeQuota" = true WHERE "freeClaimOrganizationId" IS NOT NULL;

-- DropIndex
DROP INDEX "Post0Batch_freeClaimOrganizationId_key";

-- AlterTable
ALTER TABLE "Post0Batch" DROP COLUMN "freeClaimOrganizationId";
