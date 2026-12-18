-- CreateTable
CREATE TABLE "Inspiration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "title" TEXT,
    "author" TEXT,
    "cover" TEXT,
    "note" TEXT,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Inspiration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InspirationChannels" (
    "inspirationId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,

    CONSTRAINT "InspirationChannels_pkey" PRIMARY KEY ("inspirationId","integrationId")
);

-- CreateIndex
CREATE INDEX "Inspiration_organizationId_createdAt_idx" ON "Inspiration"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Inspiration_organizationId_url_key" ON "Inspiration"("organizationId", "url");

-- CreateIndex
CREATE INDEX "InspirationChannels_integrationId_idx" ON "InspirationChannels"("integrationId");

-- AddForeignKey
ALTER TABLE "Inspiration" ADD CONSTRAINT "Inspiration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspirationChannels" ADD CONSTRAINT "InspirationChannels_inspirationId_fkey" FOREIGN KEY ("inspirationId") REFERENCES "Inspiration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspirationChannels" ADD CONSTRAINT "InspirationChannels_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
