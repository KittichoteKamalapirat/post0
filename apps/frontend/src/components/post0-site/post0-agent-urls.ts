import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';

// Machine-readable discovery documents for AI agents, served under
// /.well-known (see https://isitagentready.com). URLs use this deployment's
// own origin, so dev.post0.ai advertises itself and post0.ai advertises
// production.

export const post0Origin = () =>
  new URL(process.env.FRONTEND_URL || POST0_SITE.url).origin;

export const post0AgentUrls = () => {
  const origin = post0Origin();
  return {
    mcp: `${origin}/api/mcp-oauth-dynamic`,
    mcpSetup: `${origin}/mcp`,
    serverCard: `${origin}/mcp/server-card`,
    apiCatalog: `${origin}/.well-known/api-catalog`,
    aiCatalog: `${origin}/.well-known/ai-catalog.json`,
    skills: `${origin}/.well-known/agent-skills/index.json`,
    skill: `${origin}/.well-known/agent-skills/post0-mcp/SKILL.md`,
    search: `${origin}/.well-known/search`,
    llms: `${origin}/llms.txt`,
  };
};

// Homepage Link header (RFC 8288) pointing agents at the documents above.
export const post0AgentLinkHeader = () => {
  const urls = post0AgentUrls();
  return [
    `<${urls.apiCatalog}>; rel="api-catalog"`,
    `<${urls.aiCatalog}>; rel="ai-catalog"`,
    `<${urls.mcpSetup}>; rel="service-doc"`,
    `<${urls.llms}>; rel="describedby"; type="text/plain"`,
  ].join(', ');
};

