ALTER TABLE "Organization" ADD COLUMN "post0Guest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "post0Guest" BOOLEAN NOT NULL DEFAULT false;
DROP INDEX "Post0Account_payerUserId_key";
CREATE INDEX "Post0Account_payerUserId_idx" ON "Post0Account"("payerUserId");
