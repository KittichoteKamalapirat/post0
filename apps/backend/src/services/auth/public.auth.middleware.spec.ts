import { PublicAuthMiddleware } from './public.auth.middleware';

describe('PublicAuthMiddleware', () => {
  const org = { id: 'org-1', subscription: {} };
  const run = async (authorization: Record<string, unknown> | null) => {
    const oauthService = {
      getOrgByOAuthToken: jest.fn().mockResolvedValue(authorization),
    };
    const middleware = new PublicAuthMiddleware(null!, oauthService as any);
    const res: any = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    const next = jest.fn();
    const req: any = { headers: { authorization: 'pos_token' } };
    await middleware.use(req, res, next);
    return { req, res, next };
  };

  it('accepts a legacy OAuth token that is not bound to a resource', async () => {
    const { req, next } = await run({
      organization: org,
      userId: 'user-1',
      resource: null,
    });
    expect(next).toHaveBeenCalled();
    expect(req.org.id).toBe('org-1');
  });

  it('rejects a token issued for an MCP resource', async () => {
    const { res, next } = await run({
      organization: org,
      userId: 'user-1',
      resource: 'https://post0.ai/api/mcp-oauth-dynamic',
    });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
