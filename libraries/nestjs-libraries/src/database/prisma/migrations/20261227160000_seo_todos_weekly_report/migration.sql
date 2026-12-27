-- AlterTable
ALTER TABLE "SeoCheck" ADD COLUMN     "reportDue" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "todoTries" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "todos" TEXT;

-- AlterTable
ALTER TABLE "SeoTracker" ADD COLUMN     "emailEnabled" BOOLEAN NOT NULL DEFAULT true;
