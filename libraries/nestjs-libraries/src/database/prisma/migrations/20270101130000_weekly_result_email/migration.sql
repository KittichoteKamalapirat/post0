-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "weeklyResultAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sendWeeklyResultEmails" BOOLEAN NOT NULL DEFAULT true;
