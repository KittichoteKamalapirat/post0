-- AlterTable
ALTER TABLE "SeoSiteSnapshot" ADD COLUMN     "searches" TEXT,
ADD COLUMN     "searchesAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SeoPlanDone" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "metric" TEXT,
    "value" DOUBLE PRECISION,
    "valueAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoPlanDone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeoPlanDone_organizationId_key_key" ON "SeoPlanDone"("organizationId", "key");

-- AddForeignKey
ALTER TABLE "SeoPlanDone" ADD CONSTRAINT "SeoPlanDone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
