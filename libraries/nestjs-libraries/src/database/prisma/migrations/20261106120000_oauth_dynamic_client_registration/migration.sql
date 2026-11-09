-- RFC 7591 Dynamic Client Registration for the public MCP endpoint.
-- Additive only: existing organization-owned OAuth apps keep their values.
ALTER TABLE "OAuthApp"
ALTER COLUMN "organizationId" DROP NOT NULL,
ALTER COLUMN "clientSecret" DROP NOT NULL,
ADD COLUMN "redirectUris" TEXT,
ADD COLUMN "dynamic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "tokenEndpointAuthMethod" TEXT;

CREATE INDEX "OAuthApp_dynamic_idx" ON "OAuthApp"("dynamic");
