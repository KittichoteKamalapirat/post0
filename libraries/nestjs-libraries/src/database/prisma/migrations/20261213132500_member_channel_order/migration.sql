-- AlterTable
ALTER TABLE "UserOrganization" ADD COLUMN     "channelOrder" TEXT[] DEFAULT ARRAY[]::TEXT[];
