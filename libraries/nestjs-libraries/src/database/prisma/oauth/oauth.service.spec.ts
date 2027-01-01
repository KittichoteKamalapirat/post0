import { HttpException } from '@nestjs/common';
import { createHash } from 'crypto';
import { AuthService } from '@post0/helpers/auth/auth.service';
import { OAuthService } from './oauth.service';

describe('OAuthService static authorization-code flow', () => {
  const redirectUri = 'https://chatgpt.com/connector/oauth/callback';
  const resource = 'https://post0.ai/api/mcp-oauth-chatgpt';
  const scope = 'mcp:read mcp:write';
  const verifier = 'v'.repeat(64);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const app = {
    id: 'oauth-app',
    clientId: 'post0-chatgpt',
    clientSecret: '',
    redirectUrl: redirectUri,
  };
  const authorization = {
    id: 'authorization',
    oauthAppId: app.id,
    organizationId: 'organization',
    organization: { paymentId: 'customer' },
    codeExpiresAt: new Date(Date.now() + 60_000),
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    redirectUri,
    resource,
    scope,
  };

  let repository: {
    getAppByClientId: jest.Mock;
    createAuthorization: jest.Mock;
    findByCode: jest.Mock;
    consumeAuthorizationCode: jest.Mock;
    findByRefreshToken: jest.Mock;
    rotateTokens: jest.Mock;
  };
  let service: OAuthService;

  beforeEach(() => {
    process.env.JWT_SECRET = 'oauth-test-secret';
    process.env.NEXT_PUBLIC_BACKEND_URL = 'https://post0.ai/api';
    app.clientSecret = AuthService.fixedEncryption('client-secret');
    repository = {
      getAppByClientId: jest.fn().mockResolvedValue(app),
      createAuthorization: jest.fn().mockResolvedValue({}),
      findByCode: jest.fn().mockResolvedValue(authorization),
      consumeAuthorizationCode: jest.fn().mockResolvedValue({ count: 1 }),
      findByRefreshToken: jest.fn().mockResolvedValue(authorization),
      rotateTokens: jest.fn().mockResolvedValue({ count: 1 }),
    };
    service = new OAuthService(repository as any);
  });

  it('accepts only the registered redirect URI with S256 PKCE', async () => {
    await expect(
      service.validateAuthorizationRequest(app.clientId, {
        redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        resource,
        scope,
      })
    ).resolves.toBe(app);

    await expectOAuthError(
      service.validateAuthorizationRequest(app.clientId, {
        redirectUri: 'https://attacker.example/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        resource,
        scope,
      }),
      'Invalid redirect_uri'
    );

    await expectOAuthError(
      service.validateAuthorizationRequest(app.clientId, {
        redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'plain' as 'S256',
        resource,
        scope,
      }),
      'Only S256'
    );

    await expectOAuthError(
      service.validateAuthorizationRequest(app.clientId, {
        redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        resource: 'https://post0.ai/mcp-oauth-chatgpt',
        scope,
      }),
      'Invalid MCP resource'
    );

    await expectOAuthError(
      service.validateAuthorizationRequest(app.clientId, {
        redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        resource,
        scope: 'mcp:read admin',
      }),
      'Only mcp:read mcp:write'
    );
  });

  it('binds the exact redirect URI and PKCE challenge to the code', async () => {
    await service.createAuthorizationCode(app.id, 'user', 'organization', {
      redirectUri,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
      resource,
      scope,
    });

    expect(repository.createAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({
        oauthAppId: app.id,
        userId: 'user',
        organizationId: 'organization',
        redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        resource,
        scope,
      })
    );
  });

  it('verifies PKCE and consumes an authorization code once', async () => {
    await expect(
      service.exchangeCodeForToken(
        'authorization-code',
        app.clientId,
        'client-secret',
        verifier,
        redirectUri,
        resource,
        scope
      )
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'organization',
        cus: 'customer',
        token_type: 'bearer',
        scope: 'mcp:read mcp:write',
        resource,
        access_token: expect.stringMatching(/^pos_/),
      })
    );
    expect(repository.consumeAuthorizationCode).toHaveBeenCalledTimes(1);
    // Pre-registered apps keep their long-lived token
    const [, , stored] = repository.consumeAuthorizationCode.mock.calls[0];
    expect(stored).toEqual(
      expect.objectContaining({
        accessTokenExpiresAt: null,
        refreshToken: null,
      })
    );
  });

  it('gives self-registered clients an expiring token and a refresh token', async () => {
    repository.getAppByClientId.mockResolvedValue({ ...app, dynamic: true });
    await expect(
      service.exchangeCodeForToken(
        'authorization-code',
        app.clientId,
        'client-secret',
        verifier,
        redirectUri,
        resource,
        scope
      )
    ).resolves.toEqual(
      expect.objectContaining({
        access_token: expect.stringMatching(/^pos_/),
        refresh_token: expect.stringMatching(/^por_/),
        expires_in: 3600,
      })
    );
    const [, , stored] = repository.consumeAuthorizationCode.mock.calls[0];
    expect(stored.accessTokenExpiresAt.getTime()).toBeGreaterThan(
      Date.now() + 3500_000
    );
    expect(stored.accessToken).not.toMatch(/^pos_/);
    expect(stored.refreshToken).not.toMatch(/^por_/);
  });

  it('rotates the refresh token and issues a new access token', async () => {
    repository.getAppByClientId.mockResolvedValue({ ...app, dynamic: true });
    const result = await service.refreshAccessToken(
      'por_old',
      app.clientId,
      'client-secret',
      resource
    );

    expect(result).toEqual(
      expect.objectContaining({
        access_token: expect.stringMatching(/^pos_/),
        refresh_token: expect.stringMatching(/^por_/),
        expires_in: 3600,
        resource,
      })
    );
    expect(result.refresh_token).not.toBe('por_old');
    expect(repository.findByRefreshToken).toHaveBeenCalledWith(
      AuthService.fixedEncryption('por_old')
    );
    expect(repository.rotateTokens).toHaveBeenCalledWith(
      'authorization',
      AuthService.fixedEncryption('por_old'),
      expect.objectContaining({ accessTokenExpiresAt: expect.any(Date) })
    );
  });

  it('rejects a replayed, foreign or mismatched refresh token', async () => {
    repository.getAppByClientId.mockResolvedValue({ ...app, dynamic: true });
    repository.rotateTokens.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.refreshAccessToken(
        'por_old',
        app.clientId,
        'client-secret',
        undefined
      )
    ).rejects.toThrow(HttpException);

    repository.findByRefreshToken.mockResolvedValueOnce({
      ...authorization,
      oauthAppId: 'another-app',
    });
    await expect(
      service.refreshAccessToken(
        'por_old',
        app.clientId,
        'client-secret',
        undefined
      )
    ).rejects.toThrow(HttpException);

    await expect(
      service.refreshAccessToken(
        'por_old',
        app.clientId,
        'client-secret',
        'https://post0.ai/api/mcp'
      )
    ).rejects.toThrow(HttpException);

    await expect(
      service.refreshAccessToken('por_old', app.clientId, 'wrong', undefined)
    ).rejects.toThrow(HttpException);
    expect(repository.rotateTokens).toHaveBeenCalledTimes(1);
  });

  it('rejects a wrong verifier or redirect before consuming the code', async () => {
    await expectOAuthError(
      service.exchangeCodeForToken(
        'authorization-code',
        app.clientId,
        'client-secret',
        'x'.repeat(64),
        redirectUri,
        resource,
        scope
      ),
      'Invalid code_verifier'
    );
    await expectOAuthError(
      service.exchangeCodeForToken(
        'authorization-code',
        app.clientId,
        'client-secret',
        verifier,
        'https://attacker.example/callback',
        resource,
        scope
      ),
      'redirect_uri does not match'
    );
    await expectOAuthError(
      service.exchangeCodeForToken(
        'authorization-code',
        app.clientId,
        'client-secret',
        verifier,
        redirectUri,
        'https://post0.ai/api/a-different-resource',
        scope
      ),
      'resource does not match'
    );
    expect(repository.consumeAuthorizationCode).not.toHaveBeenCalled();
  });

  it('rejects a concurrent replay when the atomic consume loses the race', async () => {
    repository.consumeAuthorizationCode.mockResolvedValue({ count: 0 });

    await expectOAuthError(
      service.exchangeCodeForToken(
        'authorization-code',
        app.clientId,
        'client-secret',
        verifier,
        redirectUri,
        resource,
        scope
      ),
      'already been used'
    );
  });
});

async function expectOAuthError(promise: Promise<unknown>, message: string) {
  try {
    await promise;
    throw new Error('Expected OAuth request to fail');
  } catch (error) {
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getResponse()).toEqual(
      expect.objectContaining({
        error_description: expect.stringContaining(message),
      })
    );
  }
}

describe('OAuthService dynamic client registration (public MCP URL)', () => {
  const resource = 'https://post0.ai/api/mcp-oauth-dynamic';
  const chatGptResource = 'https://post0.ai/api/mcp-oauth-chatgpt';
  const verifier = 'v'.repeat(64);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const claudeCallback = 'https://claude.ai/api/mcp/auth_callback';

  let repository: {
    createDynamicApp: jest.Mock;
    deleteStaleDynamicApps: jest.Mock;
    getAppByClientId: jest.Mock;
    createAuthorization: jest.Mock;
    findByCode: jest.Mock;
    consumeAuthorizationCode: jest.Mock;
  };
  let service: OAuthService;

  const dynamicApp = (overrides: Record<string, unknown> = {}) => ({
    id: 'dynamic-app',
    clientId: 'pcd_client',
    clientSecret: null,
    redirectUrl: claudeCallback,
    redirectUris: JSON.stringify([claudeCallback]),
    dynamic: true,
    tokenEndpointAuthMethod: 'none',
    ...overrides,
  });

  beforeEach(() => {
    process.env.JWT_SECRET = 'oauth-test-secret';
    process.env.NEXT_PUBLIC_BACKEND_URL = 'https://post0.ai/api';
    delete process.env.DCR_VERIFIED_DOMAINS;
    repository = {
      createDynamicApp: jest.fn().mockImplementation(async (data) => ({
        ...data,
        createdAt: new Date(0),
      })),
      deleteStaleDynamicApps: jest.fn().mockResolvedValue({ count: 0 }),
      getAppByClientId: jest.fn().mockResolvedValue(dynamicApp()),
      createAuthorization: jest.fn().mockResolvedValue({}),
      findByCode: jest.fn(),
      consumeAuthorizationCode: jest.fn().mockResolvedValue({ count: 1 }),
    };
    service = new OAuthService(repository as any);
  });

  it('registers a public PKCE client without issuing a secret', async () => {
    const result = await service.registerDynamicClient({
      redirect_uris: [claudeCallback],
      client_name: 'Claude',
      token_endpoint_auth_method: 'none',
    });

    expect(result).toEqual(
      expect.objectContaining({
        client_id: expect.stringMatching(/^pcd_/),
        token_endpoint_auth_method: 'none',
        redirect_uris: [claudeCallback],
        grant_types: ['authorization_code', 'refresh_token'],
      })
    );
    expect(result).not.toHaveProperty('client_secret');
    expect(repository.createDynamicApp).toHaveBeenCalledWith(
      expect.objectContaining({ clientSecret: undefined, name: 'Claude' })
    );
  });

  it('issues an encrypted secret to confidential clients by default', async () => {
    const result = (await service.registerDynamicClient({
      redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
    })) as { client_secret?: string; token_endpoint_auth_method: string };

    expect(result.client_secret).toMatch(/^pcs_/);
    expect(result.token_endpoint_auth_method).toBe('client_secret_basic');
    expect(repository.createDynamicApp).toHaveBeenCalledWith(
      expect.objectContaining({
        clientSecret: AuthService.fixedEncryption(result.client_secret!),
      })
    );
  });

  it('accepts loopback and private-use callbacks from native clients', async () => {
    await expect(
      service.registerDynamicClient({
        redirect_uris: [
          'http://127.0.0.1:33418/callback',
          'http://localhost:6274/oauth/callback',
          'cursor://anysphere.cursor-mcp/oauth/callback',
        ],
        token_endpoint_auth_method: 'none',
      })
    ).resolves.toBeDefined();
  });

  it('rejects unsafe or unknown redirect URIs', async () => {
    for (const [uri, message] of [
      ['javascript:alert(1)', 'not allowed'],
      ['http://attacker.example/callback', 'loopback'],
      ['https://attacker.example/callback', 'not an allowed MCP client domain'],
      [
        'https://claude.ai.attacker.example/cb',
        'not an allowed MCP client domain',
      ],
      ['https://claude.ai/cb#fragment', 'fragment'],
      ['not a url', 'Invalid redirect_uri'],
    ]) {
      await expectOAuthError(
        service.registerDynamicClient({ redirect_uris: [uri] }),
        message
      );
    }
    expect(repository.createDynamicApp).not.toHaveBeenCalled();
  });

  it('honours DCR_VERIFIED_DOMAINS', async () => {
    process.env.DCR_VERIFIED_DOMAINS = 'example.com';
    await expect(
      service.registerDynamicClient({
        redirect_uris: ['https://app.example.com/cb'],
      })
    ).resolves.toBeDefined();
    await expectOAuthError(
      service.registerDynamicClient({ redirect_uris: [claudeCallback] }),
      'not an allowed MCP client domain'
    );
  });

  it('rejects unsupported grant types and auth methods', async () => {
    await expectOAuthError(
      service.registerDynamicClient({
        redirect_uris: [claudeCallback],
        grant_types: ['client_credentials'],
      }),
      'authorization_code'
    );
    await expectOAuthError(
      service.registerDynamicClient({
        redirect_uris: [claudeCallback],
        grant_types: ['refresh_token'],
      }),
      'authorization_code'
    );
    await expect(
      service.registerDynamicClient({
        redirect_uris: [claudeCallback],
        grant_types: ['authorization_code', 'refresh_token'],
      })
    ).resolves.toEqual(
      expect.objectContaining({
        grant_types: ['authorization_code', 'refresh_token'],
      })
    );
    await expectOAuthError(
      service.registerDynamicClient({
        redirect_uris: [claudeCallback],
        token_endpoint_auth_method: 'private_key_jwt',
      }),
      'not supported'
    );
  });

  it('binds dynamic clients to their registered redirects and the two MCP resources', async () => {
    const request = {
      redirectUri: claudeCallback,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256' as const,
    };
    await expect(
      service.validateAuthorizationRequest('pcd_client', {
        ...request,
        resource,
      })
    ).resolves.toEqual(expect.objectContaining({ id: 'dynamic-app' }));
    // RFC 8707 resource omitted: defaults to the public MCP resource
    await expect(
      service.validateAuthorizationRequest('pcd_client', request)
    ).resolves.toBeDefined();

    // the ChatGPT app registers itself too
    await expect(
      service.validateAuthorizationRequest('pcd_client', {
        ...request,
        resource: chatGptResource,
      })
    ).resolves.toBeDefined();

    await expectOAuthError(
      service.validateAuthorizationRequest('pcd_client', {
        ...request,
        resource: 'https://post0.ai/api/mcp',
      }),
      'Invalid MCP resource'
    );
    await expectOAuthError(
      service.validateAuthorizationRequest('pcd_client', {
        ...request,
        redirectUri: 'https://claude.ai/other',
        resource,
      }),
      'Invalid redirect_uri'
    );
  });

  it('lets dynamic clients pick the launch site only while it is on', async () => {
    const launchpad = process.env.POST0_LAUNCHPAD_URL;
    const request = {
      redirectUri: claudeCallback,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256' as const,
      resource: 'https://launch.test/api/mcp-launchcoco',
    };
    try {
      process.env.POST0_LAUNCHPAD_URL = 'https://launch.test';
      await expect(
        service.validateAuthorizationRequest('pcd_client', request)
      ).resolves.toBeDefined();

      process.env.POST0_LAUNCHPAD_URL = '';
      for (const resource of [request.resource, '/api/mcp-launchcoco']) {
        await expectOAuthError(
          service.validateAuthorizationRequest('pcd_client', {
            ...request,
            resource,
          }),
          'Invalid MCP resource'
        );
      }
    } finally {
      process.env.POST0_LAUNCHPAD_URL = launchpad || '';
    }
  });

  it('stores the public resource when the client omits it', async () => {
    await service.createAuthorizationCode('dynamic-app', 'user', 'org', {
      redirectUri: claudeCallback,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
    });
    expect(repository.createAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({ resource })
    );
  });

  it('lets a public client exchange its code with PKCE and no secret', async () => {
    repository.findByCode.mockResolvedValue({
      id: 'authorization',
      oauthAppId: 'dynamic-app',
      organizationId: 'organization',
      organization: { paymentId: null },
      codeExpiresAt: new Date(Date.now() + 60_000),
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
      redirectUri: claudeCallback,
      resource,
      scope: 'mcp:read mcp:write',
    });

    await expect(
      service.exchangeCodeForToken(
        'code',
        'pcd_client',
        undefined,
        verifier,
        claudeCallback,
        undefined
      )
    ).resolves.toEqual(
      expect.objectContaining({
        access_token: expect.stringMatching(/^pos_/),
        resource,
      })
    );

    await expectOAuthError(
      service.exchangeCodeForToken(
        'code',
        'pcd_client',
        undefined,
        'x'.repeat(64),
        claudeCallback,
        undefined
      ),
      'Invalid code_verifier'
    );
  });

  it('still requires the secret from confidential dynamic clients', async () => {
    repository.getAppByClientId.mockResolvedValue(
      dynamicApp({
        clientSecret: AuthService.fixedEncryption('pcs_secret'),
        tokenEndpointAuthMethod: 'client_secret_basic',
      })
    );
    await expect(
      service.exchangeCodeForToken(
        'code',
        'pcd_client',
        undefined,
        verifier,
        claudeCallback,
        resource
      )
    ).rejects.toBeInstanceOf(HttpException);
    expect(repository.findByCode).not.toHaveBeenCalled();
  });
});
