ALTER TABLE "Post" ADD COLUMN "draftId" TEXT;
CREATE INDEX "Post_organizationId_draftId_idx" ON "Post" ("organizationId", "draftId");
