import { HttpException } from '@nestjs/common';
import { createHash } from 'crypto';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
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
    await service.createAuthorizationCode(app as any, 'user', 'organization', {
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
