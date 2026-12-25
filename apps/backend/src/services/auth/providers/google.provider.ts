import { google } from 'googleapis';
import { HttpException } from '@nestjs/common';
import {
  AuthProvider,
  AuthProviderAbstract,
} from '@post0/backend/services/auth/providers.interface';
import {
  AUTH_IDENTITY_NAMESPACES,
  googleEmailEvidence,
} from '@post0/nestjs-libraries/database/prisma/auth-identities/external-identity';

const defaultRedirect = () =>
  `${process.env.FRONTEND_URL}/integrations/social/youtube`;

const makeClient = (redirectUri: string) =>
  new google.auth.OAuth2({
    clientId: process.env.YOUTUBE_CLIENT_ID,
    clientSecret: process.env.YOUTUBE_CLIENT_SECRET,
    redirectUri,
  });

@AuthProvider({ provider: 'GOOGLE' })
export class GoogleProvider extends AuthProviderAbstract {
  generateLink(query?: {
    redirect_uri?: string;
    switchAccount?: string;
    state?: string;
  }) {
    const redirectUri = query?.redirect_uri || defaultRedirect();
    return makeClient(redirectUri).generateAuthUrl({
      access_type: 'online',
      prompt:
        query?.switchAccount === '1' ? 'consent select_account' : 'consent',
      state: query?.state || 'login',
      redirect_uri: redirectUri,
      scope: [
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/userinfo.email',
      ],
    });
  }

  async getToken(code: string, redirectUri?: string) {
    const client = makeClient(redirectUri || defaultRedirect());
    try {
      const { tokens } = await client.getToken(code);
      return tokens.access_token!;
    } catch (err: any) {
      // The code is single use and short lived (callback reloaded or too slow)
      if (err?.response?.data?.error === 'invalid_grant') {
        throw new HttpException(
          'Google sign-in expired, please sign in again',
          400
        );
      }
      throw err;
    }
  }

  async getUser(providerToken: string) {
    const client = makeClient(defaultRedirect());
    // The token must have been issued to this app. Google's userinfo answers
    // for a token issued to any app.
    const { aud } = await client.getTokenInfo(providerToken);
    if (!aud || aud !== process.env.YOUTUBE_CLIENT_ID) {
      throw new HttpException('Google sign-in failed, please sign in again', 400);
    }
    client.setCredentials({ access_token: providerToken });
    const { data } = await google
      .oauth2({ version: 'v2', auth: client })
      .userinfo.get();

    return {
      namespace: AUTH_IDENTITY_NAMESPACES.GOOGLE,
      subject: data.id!,
      email: googleEmailEvidence(
        data.email!,
        data.verified_email === true,
        data.hd
      ),
    };
  }
}
