const requiredUrl = (name: string, value: string | undefined) => {
  if (!value) throw new Error(`${name} is not configured`);
  return new URL(value);
};

export function post0ChatGptOAuthMetadata() {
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
  const resource = new URL(
    `${publicBackend.pathname.replace(/\/$/, '')}/mcp-oauth-chatgpt`,
    publicBackend.origin
  ).toString();

  return {
    authorizationServer: {
      issuer: resource,
      authorization_endpoint: new URL(
        '/oauth/authorize',
        frontend.origin
      ).toString(),
      token_endpoint: new URL(
        `${tokenBackend.pathname.replace(/\/$/, '')}/oauth/token`,
        tokenBackend.origin
      ).toString(),
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      token_endpoint_auth_methods_supported: [
        'client_secret_basic',
        'client_secret_post',
      ],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: ['mcp:read', 'mcp:write'],
    },
    protectedResource: {
      resource,
      authorization_servers: [resource],
      scopes_supported: ['mcp:read', 'mcp:write'],
    },
  };
}
