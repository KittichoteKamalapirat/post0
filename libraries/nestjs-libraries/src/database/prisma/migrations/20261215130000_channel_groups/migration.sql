-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "channelGroups" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "channelGroupsRevision" INTEGER NOT NULL DEFAULT 0;
