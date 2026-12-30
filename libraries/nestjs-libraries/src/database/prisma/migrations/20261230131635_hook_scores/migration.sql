-- CreateTable
CREATE TABLE "HookScore" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "line" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HookScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HookScorePosts" (
    "postId" TEXT NOT NULL,
    "hookScoreId" TEXT NOT NULL,

    CONSTRAINT "HookScorePosts_pkey" PRIMARY KEY ("postId")
);

-- CreateIndex
CREATE INDEX "HookScore_organizationId_line_idx" ON "HookScore"("organizationId", "line");

-- CreateIndex
CREATE INDEX "HookScorePosts_hookScoreId_idx" ON "HookScorePosts"("hookScoreId");

-- AddForeignKey
ALTER TABLE "HookScore" ADD CONSTRAINT "HookScore_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HookScorePosts" ADD CONSTRAINT "HookScorePosts_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HookScorePosts" ADD CONSTRAINT "HookScorePosts_hookScoreId_fkey" FOREIGN KEY ("hookScoreId") REFERENCES "HookScore"("id") ON DELETE CASCADE ON UPDATE CASCADE;
