import { createOAuthMiddleware } from './oauth-middleware';

describe('OAuth middleware with a path-prefixed public URL', () => {
  const resource = 'https://post0.ai/api/mcp-oauth-chatgpt';
  const resourceMetadata =
    'https://post0.ai/.well-known/oauth-protected-resource/api/mcp-oauth-chatgpt';

  it('challenges an unauthenticated request at the full public resource path', async () => {
    const middleware = createOAuthMiddleware({
      oauth: {
        resource,
        authorizationServers: [resource],
        validateToken: jest.fn(),
      },
      mcpPath: new URL(resource).pathname,
      resourceMetadataUrl: resourceMetadata,
    });
    const response = mockResponse();

    const result = await middleware(
      { method: 'POST', headers: {} } as any,
      response as any,
      new URL(resource)
    );

    expect(result).toEqual({ proceed: false, handled: true });
    expect(response.writeHead).toHaveBeenCalledWith(
      401,
      expect.objectContaining({
        'WWW-Authenticate': `Bearer resource_metadata="${resourceMetadata}"`,
      })
    );
  });

  it('validates a bearer token at the full public resource path', async () => {
    const validateToken = jest.fn().mockResolvedValue({
      valid: true,
      subject: 'pos_token',
    });
    const middleware = createOAuthMiddleware({
      oauth: { resource, authorizationServers: [resource], validateToken },
      mcpPath: new URL(resource).pathname,
    });

    const result = await middleware(
      {
        method: 'POST',
        headers: { authorization: 'Bearer pos_token' },
      } as any,
      mockResponse() as any,
      new URL(resource)
    );

    expect(validateToken).toHaveBeenCalledWith('pos_token', resource);
    expect(result).toEqual({
      proceed: true,
      handled: false,
      tokenValidation: { valid: true, subject: 'pos_token' },
    });
  });
});

function mockResponse() {
  return {
    writeHead: jest.fn(),
    end: jest.fn(),
  };
}
