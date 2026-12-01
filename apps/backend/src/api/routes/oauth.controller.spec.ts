import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { OAuthAuthorizedController, OAuthController } from './oauth.controller';

describe('OAuthController', () => {
  const redirectUri = 'https://chatgpt.com/connector/oauth/callback';
  const resource = 'https://post0.ai/api/mcp-oauth-chatgpt';
  const scope = 'mcp:read mcp:write';
  const codeChallenge = 'c'.repeat(43);

  it('uses client_secret_basic credentials and forwards the PKCE grant', async () => {
    const exchangeCodeForToken = jest.fn().mockResolvedValue({
      access_token: 'pos_token',
      token_type: 'bearer',
    });
    const controller = new OAuthController({ exchangeCodeForToken } as any);
    const basic = Buffer.from(
      `${encodeURIComponent('post0-client')}:${encodeURIComponent(
        'post0-secret'
      )}`
    ).toString('base64');

    await controller.token(
      {
        grant_type: 'authorization_code',
        code: 'code',
        code_verifier: 'v'.repeat(43),
        redirect_uri: redirectUri,
        resource,
        scope,
      },
      `Basic ${basic}`
    );

    expect(exchangeCodeForToken).toHaveBeenCalledWith(
      'code',
      'post0-client',
      'post0-secret',
      'v'.repeat(43),
      redirectUri,
      resource,
      scope
    );
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, OAuthController.prototype.token)
    ).toBe(200);
  });

  it('routes the refresh_token grant to token rotation', async () => {
    const refreshAccessToken = jest.fn().mockResolvedValue({
      access_token: 'pos_new',
      refresh_token: 'por_new',
    });
    const exchangeCodeForToken = jest.fn();
    const controller = new OAuthController({
      refreshAccessToken,
      exchangeCodeForToken,
    } as any);

    await controller.token({
      grant_type: 'refresh_token',
      refresh_token: 'por_old',
      client_id: 'public-client',
      resource,
    });

    expect(refreshAccessToken).toHaveBeenCalledWith(
      'por_old',
      'public-client',
      undefined,
      resource,
      undefined
    );
    expect(exchangeCodeForToken).not.toHaveBeenCalled();
    await expect(
      controller.token({ grant_type: 'password', client_id: 'public-client' })
    ).rejects.toThrow();
  });

  it('preserves state and the exact redirect on approval', async () => {
    const validateAuthorizationRequest = jest.fn().mockResolvedValue({
      id: 'oauth-app',
      redirectUrl: redirectUri,
    });
    const createAuthorizationCode = jest.fn().mockResolvedValue('code');
    const controller = new OAuthAuthorizedController({
      validateAuthorizationRequest,
      createAuthorizationCode,
    } as any);

    const result = await controller.approveOrDeny(
      {
        client_id: 'post0-client',
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        resource,
        scope,
        state: 'opaque-state',
        action: 'approve',
      },
      { id: 'user' } as any,
      { id: 'organization' } as any
    );

    expect(validateAuthorizationRequest).toHaveBeenCalledWith('post0-client', {
      redirectUri,
      codeChallenge,
      codeChallengeMethod: 'S256',
      resource,
      scope,
    });
    expect(createAuthorizationCode).toHaveBeenCalledWith(
      'oauth-app',
      'user',
      'organization',
      {
        redirectUri,
        codeChallenge,
        codeChallengeMethod: 'S256',
        resource,
        scope,
      }
    );
    expect(result.redirect).toBe(`${redirectUri}?code=code&state=opaque-state`);
  });

  it('returns only the current authorization account identity', () => {
    const controller = new OAuthAuthorizedController({} as any);

    expect(
      controller.account(
        {
          id: 'user-id',
          email: 'owner@example.com',
          name: 'Private user name',
        } as any,
        {
          id: 'organization-id',
          name: 'Video team',
          apiKey: 'secret',
        } as any
      )
    ).toEqual({
      email: 'owner@example.com',
      workspaceName: 'Video team',
    });
  });
});
