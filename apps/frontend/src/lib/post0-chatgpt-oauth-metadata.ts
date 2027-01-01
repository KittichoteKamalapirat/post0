import {
  LAUNCHPAD_NAME,
  launchpadMcpUrl,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

const requiredUrl = (name: string, value: string | undefined) => {
  if (!value) throw new Error(`${name} is not configured`);
  return new URL(value);
};

const MCP_SCOPES = ['mcp:read', 'mcp:write'];

/**
 * OAuth discovery metadata for Post0's MCP resources, mirrored from the
 * backend so it is reachable at the origin root (RFC 8414 / RFC 9728
 * path insertion: /.well-known/<type>/api/<mcp path>).
 *
 * - chatgpt: the ChatGPT app; it self-registers (RFC 7591), and a
 *   pre-registered client still works.
 * - dynamic: the public MCP URL; clients self-register (RFC 7591).
 */
export type Post0McpResource = 'chatgpt' | 'dynamic';

const resourcePaths: Record<Post0McpResource, string> = {
  chatgpt: 'mcp-oauth-chatgpt',
  dynamic: 'mcp-oauth-dynamic',
};

export function post0McpOAuthMetadata(kind: Post0McpResource) {
  const frontend = requiredUrl('FRONTEND_URL', process.env.FRONTEND_URL);
  const publicBackend = requiredUrl(
    'NEXT_PUBLIC_BACKEND_URL',
    process.env.NEXT_PUBLIC_BACKEND_URL
  );
  const tokenBackend = requiredUrl(
    'OAuth token backend URL',
    process.env.NEXT_PUBLIC_OVERRIDE_BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL
  );
  const backendPath = (path: string, base: URL) =>
    new URL(
      `${base.pathname.replace(/\/$/, '')}/${path}`,
      base.origin
    ).toString();

  const resource = backendPath(resourcePaths[kind], publicBackend);

  return {
    authorizationServer: {
      issuer: resource,
      authorization_endpoint: new URL(
        '/oauth/authorize',
        frontend.origin
      ).toString(),
      token_endpoint: backendPath('oauth/token', tokenBackend),
      registration_endpoint: backendPath('oauth/register', tokenBackend),
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: [
        'client_secret_basic',
        'client_secret_post',
        'none',
      ],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: MCP_SCOPES,
    },
    protectedResource: {
      resource,
      authorization_servers: [resource],
      scopes_supported: MCP_SCOPES,
      bearer_methods_supported: ['header'],
      resource_name: 'Post0',
    },
  };
}

export function post0ChatGptOAuthMetadata() {
  return post0McpOAuthMetadata('chatgpt');
}

// The launch site's own MCP resource, on its own address. Null while that site
// is switched off
export function launchpadMcpOAuthMetadata() {
  const resource = launchpadMcpUrl();
  if (!resource) {
    return null;
  }
  const { authorizationServer, protectedResource } =
    post0McpOAuthMetadata('dynamic');
  return {
    authorizationServer: {
      ...authorizationServer,
      issuer: resource,
      // names the resource, then goes on to Post0's consent screen
      authorization_endpoint: `${resource}/authorize`,
      token_endpoint: `${launchpadUrl()}/api/oauth/token`,
      registration_endpoint: `${launchpadUrl()}/api/oauth/register`,
    },
    protectedResource: {
      ...protectedResource,
      resource,
      authorization_servers: [resource],
      resource_name: LAUNCHPAD_NAME,
    },
  };
}

const metadataHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=3600',
};

/** Next.js route handlers serving one metadata document. */
export function post0McpMetadataRoute(
  kind: Post0McpResource | 'launchpad',
  document: 'authorizationServer' | 'protectedResource'
) {
  return {
    GET: () => {
      const metadata =
        kind === 'launchpad'
          ? launchpadMcpOAuthMetadata()
          : post0McpOAuthMetadata(kind);
      return metadata
        ? Response.json(metadata[document], { headers: metadataHeaders })
        : new Response('Not found', { status: 404 });
    },
    OPTIONS: () =>
      new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
        },
      }),
  };
}
