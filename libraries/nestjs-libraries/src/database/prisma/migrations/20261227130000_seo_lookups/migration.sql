-- CreateTable
CREATE TABLE "SeoLookup" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "input" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "credits" INTEGER NOT NULL,
    "cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "result" TEXT,
    "delivered" INTEGER NOT NULL DEFAULT 0,
    "ranked" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoLookup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoLookup_organizationId_kind_createdAt_idx" ON "SeoLookup"("organizationId", "kind", "createdAt");

-- AddForeignKey
ALTER TABLE "SeoLookup" ADD CONSTRAINT "SeoLookup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
