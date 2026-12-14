import { decode, sign, verify } from 'jsonwebtoken';
import { createPublicKey } from 'crypto';
import {
  AuthProvider,
  AuthProviderAbstract,
} from '@post0/backend/services/auth/providers.interface';
import {
  AUTH_IDENTITY_NAMESPACES,
  appleEmailEvidence,
} from '@post0/nestjs-libraries/database/prisma/auth-identities/external-identity';

const getConfig = () => {
  const { APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY } =
    process.env;

  if (
    !APPLE_CLIENT_ID ||
    !APPLE_TEAM_ID ||
    !APPLE_KEY_ID ||
    !APPLE_PRIVATE_KEY
  ) {
    throw new Error('APPLE environment variables are not set');
  }

  return {
    clientId: APPLE_CLIENT_ID,
    teamId: APPLE_TEAM_ID,
    keyId: APPLE_KEY_ID,
    privateKey: APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  };
};

const defaultRedirect = () =>
  `${
    process?.env?.NEXT_PUBLIC_BACKEND_URL?.indexOf('https') === -1
      ? 'https://redirectmeto.com/'
      : ''
  }${process.env.NEXT_PUBLIC_BACKEND_URL}/auth/oauth/apple/redirect`;

const clientSecret = (clientId: string) => {
  const { APPLE_TEAM_ID: teamId, APPLE_KEY_ID: keyId, APPLE_PRIVATE_KEY } = process.env;
  if (!teamId || !keyId || !APPLE_PRIVATE_KEY) throw new Error('Apple signing unavailable');
  const privateKey = APPLE_PRIVATE_KEY.replace(/\\n/g, '\n');
  return sign({}, privateKey, {
    algorithm: 'ES256',
    expiresIn: '5m',
    audience: 'https://appleid.apple.com',
    issuer: teamId,
    subject: clientId,
    keyid: keyId,
  });
};

@AuthProvider({ provider: 'APPLE' })
export class AppleProvider extends AuthProviderAbstract {
  static canRevokeNative() {
    return !!(process.env.APPLE_TEAM_ID && process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY);
  }

  // Post0 stores no Apple refresh token. Exchange a fresh native code only at
  // deletion, then revoke it without logging or persisting credentials.
  static async revokeNative(code: string, subject: string) {
    const client_id = process.env.APPLE_AUTH_AUDIENCE || 'com.kittishane.post0';
    const client_secret = clientSecret(client_id);
    const request = (endpoint: 'token' | 'revoke', fields: Record<string, string>) =>
      fetch('https://appleid.apple.com/auth/' + endpoint, {
        method: 'POST',
        body: new URLSearchParams({ client_id, client_secret, ...fields }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    const response = await request('token', { code, grant_type: 'authorization_code' });
    if (!response.ok) throw new Error('Apple code exchange failed');
    const { id_token, refresh_token } = await response.json();
    // This token is obtained directly from Apple's TLS endpoint, never
    // supplied by the client. Do not revoke a different Apple account.
    const claims = decode(id_token);
    if (!claims || typeof claims === 'string' || claims.iss !== 'https://appleid.apple.com' ||
        claims.aud !== client_id || claims.sub !== subject || !refresh_token) {
      throw new Error('Invalid Apple account');
    }
    const revoked = await request('revoke', {
      token: refresh_token,
      token_type_hint: 'refresh_token',
    });
    if (!revoked.ok) throw new Error('Apple revocation failed');
  }

  generateLink(query?: { redirect_uri?: string; state?: string }) {
    const { clientId } = getConfig();
    const url = new URL('https://appleid.apple.com/auth/authorize');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set(
      'redirect_uri',
      query?.redirect_uri || defaultRedirect()
    );
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('response_mode', 'form_post');
    url.searchParams.set('scope', 'name email');
    url.searchParams.set('state', query?.state || 'login');
    return url.toString();
  }

  async getToken(code: string, redirectUri?: string): Promise<string> {
    // the native iOS flow has no code exchange - the app sends the id_token
    // directly, which getUser verifies against Apple's public keys
    const decoded = decode(code);
    if (
      decoded &&
      typeof decoded === 'object' &&
      decoded.iss === 'https://appleid.apple.com'
    ) {
      return code;
    }

    const { clientId } = getConfig();
    const response = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri || defaultRedirect(),
        client_id: clientId,
        client_secret: clientSecret(clientId),
      }).toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token request failed: ${error}`);
    }

    const { id_token } = await response.json();
    if (!id_token) {
      throw new Error('Invalid provider token');
    }

    return id_token;
  }

  async getUser(providerToken: string) {
    const { clientId } = getConfig();
    const decoded = decode(providerToken, { complete: true });
    const { keys } = await (
      await fetch('https://appleid.apple.com/auth/keys')
    ).json();

    const key = keys.find(
      (k: { kid: string }) => k.kid === decoded?.header?.kid
    );
    if (!key) {
      throw new Error('Invalid provider token');
    }

    // native tokens carry the app bundle id as audience instead of the
    // web services id
    const audience: [string, ...string[]] = process.env.APPLE_APP_BUNDLE_ID
      ? [clientId, process.env.APPLE_APP_BUNDLE_ID]
      : [clientId];

    // the id_token must be verified against Apple's public keys because it is
    // sent back from the client as the providerToken during registration
    const payload = verify(
      providerToken,
      createPublicKey({ key, format: 'jwk' }),
      {
        algorithms: ['RS256'],
        audience,
        issuer: 'https://appleid.apple.com',
      }
    ) as unknown as {
      sub: string;
      email?: string;
      email_verified?: boolean | 'true' | 'false';
    };

    // Post0 keeps sign-ins in AuthIdentity (see external-identity.ts)
    return {
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: payload.sub,
      email: payload.email
        ? appleEmailEvidence(
            payload.email,
            payload.email_verified === true || payload.email_verified === 'true'
          )
        : undefined,
    };
  }
}
