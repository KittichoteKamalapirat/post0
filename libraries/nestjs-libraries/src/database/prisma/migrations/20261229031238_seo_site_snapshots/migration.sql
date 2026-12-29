-- CreateTable
CREATE TABLE "SeoSiteSnapshot" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "month" TIMESTAMP(3) NOT NULL,
    "keywords" INTEGER NOT NULL,
    "top3" INTEGER,
    "from4To10" INTEGER,
    "from11To20" INTEGER,
    "from21To100" INTEGER,
    "visits" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL,
    "historyAt" TIMESTAMP(3),
    "lookupId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoSiteSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoWebsite" (
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "nextRunAt" TIMESTAMP(3),
    "skippedReason" TEXT,
    "skippedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoWebsite_pkey" PRIMARY KEY ("organizationId")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeoSiteSnapshot_organizationId_domain_market_month_key" ON "SeoSiteSnapshot"("organizationId", "domain", "market", "month");

-- CreateIndex
CREATE INDEX "SeoWebsite_nextRunAt_idx" ON "SeoWebsite"("nextRunAt");

-- AddForeignKey
ALTER TABLE "SeoSiteSnapshot" ADD CONSTRAINT "SeoSiteSnapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeoWebsite" ADD CONSTRAINT "SeoWebsite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
