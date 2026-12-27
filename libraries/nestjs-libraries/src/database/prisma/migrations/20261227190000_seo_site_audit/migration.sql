-- CreateTable
CREATE TABLE "SeoSiteAudit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "maxPages" INTEGER NOT NULL,
    "pagesRead" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER,
    "report" JSONB,
    "error" TEXT,
    "cutOff" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SeoSiteAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoSiteAuditPage" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "facts" JSONB NOT NULL,
    "findings" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "SeoSiteAuditPage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoSiteAudit_organizationId_createdAt_idx" ON "SeoSiteAudit"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeoSiteAuditPage_auditId_url_key" ON "SeoSiteAuditPage"("auditId", "url");

-- AddForeignKey
ALTER TABLE "SeoSiteAudit" ADD CONSTRAINT "SeoSiteAudit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeoSiteAuditPage" ADD CONSTRAINT "SeoSiteAuditPage_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "SeoSiteAudit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
