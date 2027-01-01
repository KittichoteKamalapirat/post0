import {
  LAUNCHPAD_MCP_PATH,
  launchpadMcpUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

/**
 * OAuth-protected MCP resources served by the backend.
 *
 * Each path is its own RFC 9728 protected resource and RFC 8414 path-based
 * issuer, so a token minted for one can never be replayed against another.
 *
 * - /mcp-oauth-chatgpt: the ChatGPT app (file-attachment tool schema).
 * - /mcp-oauth-dynamic: the public MCP URL for every other client (Claude,
 *   Cursor, VS Code, directories).
 *
 * - /mcp-launchcoco: the launch site's own tools, on its own address and only
 *   while that site is switched on (launchpad.config.ts).
 *
 * Clients of all register themselves through RFC 7591 Dynamic Client
 * Registration at /oauth/register; a client pre-registered for the ChatGPT
 * app still works there.
 */
export const CHATGPT_MCP_PATH = '/mcp-oauth-chatgpt';
export const DYNAMIC_MCP_PATH = '/mcp-oauth-dynamic';

export const MCP_SCOPES = ['mcp:read', 'mcp:write'] as const;

const backendBase = () => {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backendUrl) {
    throw new Error('NEXT_PUBLIC_BACKEND_URL is not configured');
  }
  return `${backendUrl.replace(/\/$/, '')}/`;
};

/** Absolute URL of a backend MCP path, keeping any /api prefix. */
export const mcpResourceUrl = (path: string) =>
  path === LAUNCHPAD_MCP_PATH
    ? launchpadMcpUrl()
    : new URL(path.replace(/^\//, ''), backendBase()).toString();
