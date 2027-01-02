-- CreateTable
CREATE TABLE "SeoStrengthSite" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoStrengthSite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoStrengthReading" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoStrengthReading_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeoStrengthSite_organizationId_domain_key" ON "SeoStrengthSite"("organizationId", "domain");

-- CreateIndex
CREATE INDEX "SeoStrengthSite_checkedAt_idx" ON "SeoStrengthSite"("checkedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeoStrengthReading_organizationId_domain_day_key" ON "SeoStrengthReading"("organizationId", "domain", "day");

-- AddForeignKey
ALTER TABLE "SeoStrengthSite" ADD CONSTRAINT "SeoStrengthSite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeoStrengthReading" ADD CONSTRAINT "SeoStrengthReading_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
