import {
  AuthProvider,
  AuthProviderAbstract,
} from '@post0/backend/services/auth/providers.interface';

@AuthProvider({ provider: 'GENERIC' })
export class OauthProvider extends AuthProviderAbstract {
  private getConfig() {
    const {
      POST0_OAUTH_AUTH_URL,
      POST0_OAUTH_CLIENT_ID,
      POST0_OAUTH_CLIENT_SECRET,
      POST0_OAUTH_TOKEN_URL,
      POST0_OAUTH_USERINFO_URL,
      FRONTEND_URL,
    } = process.env;

    if (
      !POST0_OAUTH_USERINFO_URL ||
      !POST0_OAUTH_TOKEN_URL ||
      !POST0_OAUTH_CLIENT_ID ||
      !POST0_OAUTH_CLIENT_SECRET ||
      !POST0_OAUTH_AUTH_URL ||
      !FRONTEND_URL
    ) {
      throw new Error('POST0_OAUTH environment variables are not set');
    }

    return {
      authUrl: POST0_OAUTH_AUTH_URL,
      clientId: POST0_OAUTH_CLIENT_ID,
      clientSecret: POST0_OAUTH_CLIENT_SECRET,
      tokenUrl: POST0_OAUTH_TOKEN_URL,
      userInfoUrl: POST0_OAUTH_USERINFO_URL,
      frontendUrl: FRONTEND_URL,
    };
  }

  generateLink(query?: { state?: string }): string {
    const { authUrl, clientId, frontendUrl } = this.getConfig();
    const params = new URLSearchParams({
      client_id: clientId,
      scope: 'openid profile email',
      response_type: 'code',
      state: query?.state || 'login',
      redirect_uri: `${frontendUrl}/settings`,
    });

    return `${authUrl}?${params.toString()}`;
  }

  async getToken(code: string, _redirectUri?: string): Promise<string> {
    const { tokenUrl, clientId, clientSecret, frontendUrl } = this.getConfig();
    const response = await fetch(`${tokenUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${frontendUrl}/settings`,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token request failed: ${error}`);
    }

    const { access_token } = await response.json();
    return access_token;
  }

  async getUser(access_token: string) {
    const { userInfoUrl } = this.getConfig();
    const response = await fetch(`${userInfoUrl}`, {
      headers: {
        Authorization: `Bearer ${access_token}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`User info request failed: ${error}`);
    }

    const { email, sub } = await response.json();
    return {
      namespace: process.env.POST0_OAUTH_ISSUER || new URL(userInfoUrl).origin,
      subject: String(sub),
      email: email
        ? {
            address: String(email),
            verified: false,
            authority: 'non-authoritative' as const,
            delivery: 'direct' as const,
          }
        : undefined,
    };
  }
}
