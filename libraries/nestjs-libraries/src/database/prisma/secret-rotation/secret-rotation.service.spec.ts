import { AuthService } from '@post0/helpers/auth/auth.service';
import { SecretRotationService } from './secret-rotation.service';

const encryptWith = (secret: string, value: string) => {
  const current = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  const encrypted = AuthService.fixedEncryption(value);
  process.env.JWT_SECRET = current;
  return encrypted;
};

const repository = (organizations: any[]) => ({
  getPage: jest.fn(async (model: string, _column: string, after?: string) =>
    model === 'organization'
      ? organizations.filter((p) => !after || p.id > after).slice(0, 2)
      : []
  ),
  replace: jest.fn(async (_m: string, column: string, row: any, value: string) => {
    organizations.find((p) => p.id === row.id)[column] = value;
    return { count: 1 };
  }),
});

describe('SecretRotationService', () => {
  const env = { ...process.env };

  beforeEach(() => {
    process.env.JWT_SECRET = 'new-secret';
    process.env.JWT_SECRET_PREVIOUS = 'old-secret';
  });

  afterEach(() => {
    process.env = { ...env };
  });

  it('moves every page to the current secret and is safe to run again', async () => {
    const rows = ['a', 'b', 'c'].map((id) => ({
      id,
      updatedAt: null as Date | null,
      apiKey: encryptWith('old-secret', `api-key-of-workspace-${id}`),
    }));
    const repo = repository(rows);
    const service = new SecretRotationService(repo as any);

    await service.rotate();
    expect(rows.map((p) => AuthService.fixedDecryption(p.apiKey))).toEqual([
      'api-key-of-workspace-a',
      'api-key-of-workspace-b',
      'api-key-of-workspace-c',
    ]);

    await service.rotate();
    expect(repo.replace).toHaveBeenCalledTimes(3);
  });

  it('does nothing without a previous secret', async () => {
    delete process.env.JWT_SECRET_PREVIOUS;
    const repo = repository([]);
    await new SecretRotationService(repo as any).rotate();
    expect(repo.getPage).not.toHaveBeenCalled();
  });

  it('never mistakes a value under the current secret for an old one', () => {
    for (let i = 0; i < 3000; i++) {
      const value = AuthService.fixedEncryption(`token-${i}-abcdefghijklmnop`);
      expect(AuthService.reencrypt(value, 'old-secret')).toBeNull();
    }
  });
});
