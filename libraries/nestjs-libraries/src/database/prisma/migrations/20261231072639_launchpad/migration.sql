-- CreateTable
CREATE TABLE "LaunchpadProduct" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "site" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "logo" TEXT,
    "picture" TEXT,
    "categories" TEXT[],
    "price" TEXT NOT NULL,
    "makerName" TEXT,
    "makerX" TEXT,
    "storeUrl" TEXT,
    "videoUrl" TEXT,
    "offer" TEXT,
    "story" TEXT,
    "week" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "liveEmailAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaunchpadProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaunchpadVote" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaunchpadVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LaunchpadProduct_slug_key" ON "LaunchpadProduct"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "LaunchpadProduct_site_key" ON "LaunchpadProduct"("site");

-- CreateIndex
CREATE INDEX "LaunchpadProduct_week_idx" ON "LaunchpadProduct"("week");

-- CreateIndex
CREATE INDEX "LaunchpadProduct_organizationId_idx" ON "LaunchpadProduct"("organizationId");

-- CreateIndex
CREATE INDEX "LaunchpadVote_userId_idx" ON "LaunchpadVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LaunchpadVote_productId_userId_key" ON "LaunchpadVote"("productId", "userId");

-- AddForeignKey
ALTER TABLE "LaunchpadProduct" ADD CONSTRAINT "LaunchpadProduct_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchpadVote" ADD CONSTRAINT "LaunchpadVote_productId_fkey" FOREIGN KEY ("productId") REFERENCES "LaunchpadProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaunchpadVote" ADD CONSTRAINT "LaunchpadVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
