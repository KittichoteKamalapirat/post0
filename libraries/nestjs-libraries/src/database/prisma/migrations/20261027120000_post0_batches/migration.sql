ALTER TYPE "State" ADD VALUE IF NOT EXISTS 'BLOCKED';
ALTER TYPE "CreationMethod" ADD VALUE IF NOT EXISTS 'POST0';

CREATE TABLE "Post0Account" (
    "organizationId" TEXT NOT NULL,
    "payerUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Post0Account_pkey" PRIMARY KEY ("organizationId")
);

CREATE UNIQUE INDEX "Post0Account_payerUserId_key" ON "Post0Account"("payerUserId");

CREATE TABLE "Post0Batch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "freeClaimOrganizationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Post0Batch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Post0Batch_organizationId_idempotencyKey_key" ON "Post0Batch"("organizationId", "idempotencyKey");
CREATE UNIQUE INDEX "Post0Batch_freeClaimOrganizationId_key" ON "Post0Batch"("freeClaimOrganizationId");
CREATE INDEX "Post0Batch_organizationId_state_idx" ON "Post0Batch"("organizationId", "state");

ALTER TABLE "Post" ADD COLUMN "post0BatchId" TEXT;
CREATE INDEX "Post_post0BatchId_idx" ON "Post"("post0BatchId");

ALTER TABLE "Post0Account" ADD CONSTRAINT "Post0Account_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Post0Account" ADD CONSTRAINT "Post0Account_payerUserId_fkey" FOREIGN KEY ("payerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Post0Batch" ADD CONSTRAINT "Post0Batch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Post0Batch" ADD CONSTRAINT "Post0Batch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Post" ADD CONSTRAINT "Post_post0BatchId_fkey" FOREIGN KEY ("post0BatchId") REFERENCES "Post0Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
