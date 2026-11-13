import { Injectable } from '@nestjs/common';
import { createHash, createPublicKey, timingSafeEqual } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import jwt, { JwtHeader, JwtPayload, SigningKeyCallback } from 'jsonwebtoken';
import { NativeAuthDto } from '@gitroom/nestjs-libraries/dtos/auth/native-auth.dto';
import {
  appleEmailEvidence,
  AUTH_IDENTITY_NAMESPACES,
  ExternalIdentity,
  googleEmailEvidence,
} from '@gitroom/nestjs-libraries/database/prisma/auth-identities/external-identity';
import { Provider } from '@prisma/client';

type VerifiedNativeIdentity = ExternalIdentity;

type AppleJwk = Record<string, string | undefined> & {
  kid: string;
  kty: string;
  use?: string;
  alg?: string;
};

type AppleJwks = {
  keys: AppleJwk[];
};

const appleIssuer = 'https://appleid.apple.com';
const appleJwksUrl = 'https://appleid.apple.com/auth/keys';
const defaultAppleAudience = 'com.kittishane.post0';
const defaultGoogleServerClientId =
  '505093554934-alkd3pekt0ss6lbg7o9s37tff30quhm8.apps.googleusercontent.com';
const defaultGoogleIosClientId =
  '505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne.apps.googleusercontent.com';
const appleKeyCacheLifetimeMs = 60 * 60 * 1000;

@Injectable()
export class NativeAuthVerifierService {
  private readonly googleClient = new OAuth2Client();
  private appleKeys?: { expiresAt: number; keys: AppleJwk[] };

  async verify(body: NativeAuthDto): Promise<VerifiedNativeIdentity> {
    if (body.provider === 'GOOGLE') {
      return this.verifyGoogle(body.identityToken);
    }

    return this.verifyApple(body.identityToken, body.nonce);
  }

  private async verifyGoogle(
    identityToken: string
  ): Promise<VerifiedNativeIdentity> {
    const audience = [
      process.env.GOOGLE_AUTH_SERVER_CLIENT_ID || defaultGoogleServerClientId,
      process.env.GOOGLE_AUTH_IOS_CLIENT_ID || defaultGoogleIosClientId,
    ].filter((value): value is string => Boolean(value));

    const ticket = await this.googleClient.verifyIdToken({
      idToken: identityToken,
      audience,
    });
    const payload = ticket.getPayload();

    if (!payload?.sub) {
      throw new Error('Invalid native identity token');
    }

    return {
      provider: Provider.GOOGLE,
      namespace: AUTH_IDENTITY_NAMESPACES.GOOGLE,
      subject: payload.sub,
      email: payload.email
        ? googleEmailEvidence(
            payload.email,
            payload.email_verified === true,
            payload.hd
          )
        : undefined,
    };
  }

  private async verifyApple(
    identityToken: string,
    nonce?: string
  ): Promise<VerifiedNativeIdentity> {
    const payload = await new Promise<JwtPayload>((resolve, reject) => {
      jwt.verify(
        identityToken,
        (header: JwtHeader, callback: SigningKeyCallback) => {
          this.getAppleSigningKey(header)
            .then((key) => callback(null, key))
            .catch((error) => callback(error));
        },
        {
          algorithms: ['RS256'],
          issuer: appleIssuer,
          audience: process.env.APPLE_AUTH_AUDIENCE || defaultAppleAudience,
        },
        (error, decoded) => {
          if (error || !decoded || typeof decoded === 'string') {
            reject(error || new Error('Invalid native identity token'));
            return;
          }
          resolve(decoded);
        }
      );
    });

    if (!payload.sub) {
      throw new Error('Invalid native identity token');
    }

    // The iOS app always sends the raw nonce. Without it, a leaked identity
    // token could be replayed here while it is still valid.
    if (!nonce || !this.matchesAppleNonce(payload.nonce, nonce)) {
      throw new Error('Invalid native identity token');
    }

    const email = typeof payload.email === 'string' ? payload.email : undefined;
    const emailVerified =
      payload.email_verified === true || payload.email_verified === 'true';

    return {
      provider: Provider.APPLE,
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: payload.sub,
      email: email ? appleEmailEvidence(email, emailVerified) : undefined,
    };
  }

  private matchesAppleNonce(claim: unknown, rawNonce: string) {
    if (typeof claim !== 'string') {
      return false;
    }

    const expected = createHash('sha256').update(rawNonce).digest();
    const actual = Buffer.from(claim, 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }

  private async getAppleSigningKey(header: JwtHeader) {
    if (header.alg !== 'RS256' || !header.kid) {
      throw new Error('Invalid native identity token');
    }

    let keys = await this.getAppleKeys();
    let key = keys.find(
      (candidate) =>
        candidate.kid === header.kid &&
        candidate.kty === 'RSA' &&
        (!candidate.use || candidate.use === 'sig') &&
        (!candidate.alg || candidate.alg === 'RS256')
    );

    if (!key) {
      keys = await this.getAppleKeys(true);
      key = keys.find(
        (candidate) =>
          candidate.kid === header.kid &&
          candidate.kty === 'RSA' &&
          (!candidate.use || candidate.use === 'sig') &&
          (!candidate.alg || candidate.alg === 'RS256')
      );
    }

    if (!key) {
      throw new Error('Invalid native identity token');
    }

    return createPublicKey({ key, format: 'jwk' }).export({
      type: 'spki',
      format: 'pem',
    });
  }

  private async getAppleKeys(forceRefresh = false) {
    if (
      !forceRefresh &&
      this.appleKeys &&
      this.appleKeys.expiresAt > Date.now()
    ) {
      return this.appleKeys.keys;
    }

    const response = await fetch(appleJwksUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      throw new Error('Unable to verify native identity token');
    }

    const body = (await response.json()) as AppleJwks;
    if (!Array.isArray(body.keys) || !body.keys.length) {
      throw new Error('Unable to verify native identity token');
    }

    this.appleKeys = {
      expiresAt: Date.now() + appleKeyCacheLifetimeMs,
      keys: body.keys,
    };
    return body.keys;
  }
}
