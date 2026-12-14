import 'reflect-metadata';
import { generateKeyPairSync } from 'crypto';
import { sign } from 'jsonwebtoken';
import { AppleProvider } from './apple.provider';

describe('native Apple account removal', () => {
  const env = process.env;
  const originalFetch = global.fetch;
  const client = 'com.kittishane.post0';
  const key = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
  const exchange = (sub: string) => jest.fn().mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      id_token: sign({ iss: 'https://appleid.apple.com', sub, aud: client }, 'test'),
      refresh_token: 'refresh',
    }),
  });

  beforeEach(() => {
    process.env = {
      ...env, APPLE_AUTH_AUDIENCE: client, APPLE_TEAM_ID: 'test',
      APPLE_KEY_ID: 'key', APPLE_CLIENT_ID: 'web',
      APPLE_PRIVATE_KEY: key.export({ format: 'pem', type: 'pkcs8' }).toString(),
    };
  });

  afterEach(() => {
    process.env = env;
    global.fetch = originalFetch;
  });

  it('uses the bundle id to exchange a fresh code and revoke the linked account', async () => {
    const mock = exchange('linked').mockResolvedValueOnce({ ok: true });
    global.fetch = mock;
    await AppleProvider.revokeNative('code', 'linked');
    expect(mock.mock.calls[0][0]).toBe('https://appleid.apple.com/auth/token');
    expect(mock.mock.calls[0][1].body.get('client_id')).toBe(client);
    expect(mock.mock.calls[1][0]).toBe('https://appleid.apple.com/auth/revoke');
    expect(mock.mock.calls[1][1].body.get('token')).toBe('refresh');
  });

  it('never revokes another sign-in', async () => {
    global.fetch = exchange('other');
    await expect(AppleProvider.revokeNative('code', 'linked')).rejects.toThrow();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('reports an unsuccessful revocation', async () => {
    global.fetch = exchange('linked').mockResolvedValueOnce({ ok: false });
    await expect(AppleProvider.revokeNative('code', 'linked')).rejects.toThrow();
  });

  it('supports manual revocation without an Apple signing key', () => {
    delete process.env.APPLE_PRIVATE_KEY;
    expect(AppleProvider.canRevokeNative()).toBe(false);
  });
});
