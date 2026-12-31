-- AlterTable
ALTER TABLE "User" ADD COLUMN     "milestoneEmailAt" TIMESTAMP(3),
ADD COLUMN     "sendMilestoneEmails" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "PostViewMilestone" (
    "postId" TEXT NOT NULL,
    "mark" INTEGER NOT NULL,

    CONSTRAINT "PostViewMilestone_pkey" PRIMARY KEY ("postId")
);

-- CreateTable
CREATE TABLE "ChannelMilestoneCheck" (
    "integrationId" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChannelMilestoneCheck_pkey" PRIMARY KEY ("integrationId")
);

-- AddForeignKey
ALTER TABLE "PostViewMilestone" ADD CONSTRAINT "PostViewMilestone_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChannelMilestoneCheck" ADD CONSTRAINT "ChannelMilestoneCheck_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
