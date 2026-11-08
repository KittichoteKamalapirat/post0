ALTER TABLE "OAuthAuthorization"
ADD COLUMN "codeChallenge" TEXT,
ADD COLUMN "codeChallengeMethod" TEXT,
ADD COLUMN "redirectUri" TEXT,
ADD COLUMN "resource" TEXT,
ADD COLUMN "scope" TEXT;
