import { HttpException } from '@nestjs/common';
import {
  AuthProvider,
  AuthProviderAbstract,
} from '@post0/backend/services/auth/providers.interface';
import { AUTH_IDENTITY_NAMESPACES } from '@post0/nestjs-libraries/database/prisma/auth-identities/external-identity';

@AuthProvider({ provider: 'GITHUB' })
export class GithubProvider extends AuthProviderAbstract {
  generateLink(query?: { state?: string }): string {
    return `https://github.com/login/oauth/authorize?client_id=${
      process.env.GITHUB_CLIENT_ID
    }&scope=user:email&state=${
      query?.state || 'login'
    }&redirect_uri=${encodeURIComponent(
      `${process.env.FRONTEND_URL}/settings`
    )}`;
  }

  async getToken(code: string, _redirectUri?: string): Promise<string> {
    const { access_token } = await (
      await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: `${process.env.FRONTEND_URL}/settings`,
        }),
      })
    ).json();

    return access_token;
  }

  // The token must have been issued to this app. GitHub's user API answers
  // for a token issued to any app.
  private async checkToken(access_token: string) {
    const check = await fetch(
      `https://api.github.com/applications/${process.env.GITHUB_CLIENT_ID}/token`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(
            `${process.env.GITHUB_CLIENT_ID}:${process.env.GITHUB_CLIENT_SECRET}`
          ).toString('base64')}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ access_token }),
      }
    );
    if (!check.ok) {
      throw new HttpException('GitHub sign-in failed, please sign in again', 400);
    }
  }

  async getUser(access_token: string) {
    await this.checkToken(access_token);
    const data = await (
      await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `token ${access_token}`,
        },
      })
    ).json();

    const emails: { email: string; primary?: boolean; verified?: boolean }[] =
      await (
        await fetch('https://api.github.com/user/emails', {
          headers: {
            Authorization: `token ${access_token}`,
          },
        })
      ).json();
    // Only an address GitHub has verified, preferring the primary one. Anyone
    // can add an unverified address on GitHub, and User.email is unique, so
    // taking the first entry let a stranger take someone else's email.
    const verified = emails.filter((item) => item.verified);
    const email = (verified.find((item) => item.primary) || verified[0])?.email;

    return {
      namespace: AUTH_IDENTITY_NAMESPACES.GITHUB,
      subject: String(data.id),
      // No verified address: an existing GitHub identity still signs in, a new
      // one can't create an account.
      email: email
        ? {
            address: email,
            verified: false,
            authority: 'non-authoritative' as const,
            delivery: 'direct' as const,
          }
        : undefined,
    };
  }
}
