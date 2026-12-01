import { createHash, generateKeyPairSync } from 'crypto';
import jwt from 'jsonwebtoken';
import { NativeAuthVerifierService } from './native-auth-verifier.service';

describe('NativeAuthVerifierService', () => {
  const originalEnvironment = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnvironment,
      GOOGLE_AUTH_SERVER_CLIENT_ID: 'server-client',
      GOOGLE_AUTH_IOS_CLIENT_ID: 'ios-client',
      APPLE_AUTH_AUDIENCE: 'com.kittishane.post0',
    };
    jest.restoreAllMocks();
  });

  afterAll(() => {
    process.env = originalEnvironment;
  });

  it('verifies Google identity tokens against both configured audiences', async () => {
    const service = new NativeAuthVerifierService();
    const verifyIdToken = jest
      .spyOn((service as any).googleClient, 'verifyIdToken')
      .mockResolvedValue({
        getPayload: () => ({
          sub: 'google-user',
          email: 'person@example.com',
          email_verified: true,
        }),
      });

    await expect(
      service.verify({ provider: 'GOOGLE', identityToken: 'signed-google-jwt' })
    ).resolves.toEqual({
      provider: 'GOOGLE',
      namespace: 'https://accounts.google.com',
      subject: 'google-user',
      email: {
        address: 'person@example.com',
        verified: true,
        authority: 'non-authoritative',
        delivery: 'direct',
      },
    });
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'signed-google-jwt',
      audience: ['server-client', 'ios-client'],
    });
  });

  it('uses the public Post0 client IDs when Railway overrides are absent', async () => {
    delete process.env.GOOGLE_AUTH_SERVER_CLIENT_ID;
    delete process.env.GOOGLE_AUTH_IOS_CLIENT_ID;
    const service = new NativeAuthVerifierService();
    const verifyIdToken = jest
      .spyOn((service as any).googleClient, 'verifyIdToken')
      .mockResolvedValue({
        getPayload: () => ({
          sub: 'google-user',
          email: 'person@example.com',
          email_verified: true,
        }),
      });

    await service.verify({
      provider: 'GOOGLE',
      identityToken: 'signed-google-jwt',
    });

    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'signed-google-jwt',
      audience: [
        '505093554934-alkd3pekt0ss6lbg7o9s37tff30quhm8.apps.googleusercontent.com',
        '505093554934-us6sdb18h2ecsr85mn3mfj5hvu2bp4ne.apps.googleusercontent.com',
      ],
    });
  });

  it.each([
    {
      email: 'person@gmail.com',
      hostedDomain: undefined,
      authority: 'authoritative',
    },
    {
      email: 'person@workspace.example',
      hostedDomain: 'workspace.example',
      authority: 'authoritative',
    },
    {
      email: 'person@workspace.example',
      hostedDomain: 'different.example',
      authority: 'non-authoritative',
    },
  ])(
    'classifies native Google email evidence for $email and $hostedDomain',
    async ({ email, hostedDomain, authority }) => {
      const service = new NativeAuthVerifierService();
      jest
        .spyOn((service as any).googleClient, 'verifyIdToken')
        .mockResolvedValue({
          getPayload: () => ({
            sub: 'google-user',
            email,
            email_verified: true,
            hd: hostedDomain,
          }),
        });

      await expect(
        service.verify({
          provider: 'GOOGLE',
          identityToken: 'signed-google-jwt',
        })
      ).resolves.toMatchObject({ email: { authority } });
    }
  );

  it('preserves an unverified Google email as non-authoritative evidence', async () => {
    const service = new NativeAuthVerifierService();
    jest
      .spyOn((service as any).googleClient, 'verifyIdToken')
      .mockResolvedValue({
        getPayload: () => ({
          sub: 'google-user',
          email: 'person@example.com',
          email_verified: false,
        }),
      });

    await expect(
      service.verify({ provider: 'GOOGLE', identityToken: 'signed-google-jwt' })
    ).resolves.toMatchObject({
      subject: 'google-user',
      email: { authority: 'non-authoritative' },
    });
  });

  it('verifies Apple signature, issuer, audience, expiry, and hashed nonce', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const kid = 'apple-key';
    const jwk = publicKey.export({ format: 'jwk' });
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }],
        }),
        { status: 200 }
      )
    );
    const nonce = 'random-one-time-nonce';
    const token = jwt.sign(
      {
        sub: 'apple-user',
        email: 'private@privaterelay.appleid.com',
        email_verified: 'true',
        nonce: createHash('sha256').update(nonce).digest('hex'),
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: kid,
        issuer: 'https://appleid.apple.com',
        audience: 'com.kittishane.post0',
        expiresIn: '5m',
      }
    );

    await expect(
      new NativeAuthVerifierService().verify({
        provider: 'APPLE',
        identityToken: token,
        nonce,
      })
    ).resolves.toEqual({
      provider: 'APPLE',
      namespace: 'https://appleid.apple.com',
      subject: 'apple-user',
      email: {
        address: 'private@privaterelay.appleid.com',
        verified: true,
        authority: 'authoritative',
        delivery: 'relay',
      },
    });
  });

  it('rejects an Apple token when its nonce does not match', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const kid = 'apple-key';
    const jwk = publicKey.export({ format: 'jwk' });
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }],
        }),
        { status: 200 }
      )
    );
    const token = jwt.sign(
      {
        sub: 'apple-user',
        nonce: createHash('sha256').update('expected').digest('hex'),
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: kid,
        issuer: 'https://appleid.apple.com',
        audience: 'com.kittishane.post0',
        expiresIn: '5m',
      }
    );

    await expect(
      new NativeAuthVerifierService().verify({
        provider: 'APPLE',
        identityToken: token,
        nonce: 'different',
      })
    ).rejects.toThrow('Invalid native identity token');
  });

  it('rejects an Apple token when the request leaves out the nonce', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const kid = 'apple-key';
    const jwk = publicKey.export({ format: 'jwk' });
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }],
        }),
        { status: 200 }
      )
    );
    const token = jwt.sign(
      {
        sub: 'apple-user',
        nonce: createHash('sha256').update('expected').digest('hex'),
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: kid,
        issuer: 'https://appleid.apple.com',
        audience: 'com.kittishane.post0',
        expiresIn: '5m',
      }
    );

    await expect(
      new NativeAuthVerifierService().verify({
        provider: 'APPLE',
        identityToken: token,
      })
    ).rejects.toThrow('Invalid native identity token');
  });

  it.each([
    {
      name: 'wrong audience',
      audience: 'com.someone.else',
      expiresIn: 300,
    },
    {
      name: 'expired token',
      audience: 'com.kittishane.post0',
      expiresIn: -60,
    },
  ])('rejects an Apple token with $name', async ({ audience, expiresIn }) => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const kid = 'apple-key';
    const jwk = publicKey.export({ format: 'jwk' });
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }],
        }),
        { status: 200 }
      )
    );
    const token = jwt.sign({ sub: 'apple-user' }, privateKey, {
      algorithm: 'RS256',
      keyid: kid,
      issuer: 'https://appleid.apple.com',
      audience,
      expiresIn,
    });

    await expect(
      new NativeAuthVerifierService().verify({
        provider: 'APPLE',
        identityToken: token,
      })
    ).rejects.toBeDefined();
  });
});
