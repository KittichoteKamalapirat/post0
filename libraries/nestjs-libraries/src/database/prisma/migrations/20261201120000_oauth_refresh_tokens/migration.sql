-- Expiring OAuth access tokens with rotating refresh tokens.
-- Additive only: existing rows keep accessTokenExpiresAt NULL, so tokens
-- issued before this change keep working until they are revoked.
ALTER TABLE "OAuthAuthorization" ADD COLUMN     "accessTokenExpiresAt" TIMESTAMP(3),
ADD COLUMN     "refreshToken" TEXT;

CREATE INDEX "OAuthAuthorization_refreshToken_idx" ON "OAuthAuthorization"("refreshToken");
