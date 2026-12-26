import { sign } from 'jsonwebtoken';
import { AuthService } from './auth.service';

describe('AuthService link tokens', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, JWT_SECRET: 'test-secret' };
  });
  afterAll(() => {
    process.env = env;
  });

  it('accepts a signed user as a session', () => {
    const token = AuthService.signJWT({ id: 'user-1', email: 'a@b.co' });
    expect(AuthService.verifySessionJWT(token)).toMatchObject({ id: 'user-1' });
  });

  it('never accepts an emailed link token as a session', () => {
    const reset = AuthService.signPurposeJWT('password-reset', { id: 'user-1' }, '20m');
    const activate = AuthService.signPurposeJWT('activate', { id: 'user-1' }, '7d');
    expect(AuthService.verifySessionJWT(reset)).toBeNull();
    expect(AuthService.verifySessionJWT(activate)).toBeNull();
  });

  it('never accepts an older reset link as a session', () => {
    const legacyReset = AuthService.signJWT({ id: 'user-1', expires: '2026-01-01 00:00:00' });
    expect(AuthService.verifySessionJWT(legacyReset)).toBeNull();
  });

  it('only accepts a link token for its own purpose', () => {
    const reset = AuthService.signPurposeJWT('password-reset', { id: 'user-1' }, '20m');
    expect(AuthService.verifyPurposeJWT(reset, 'password-reset')).toMatchObject({ id: 'user-1' });
    expect(AuthService.verifyPurposeJWT(reset, 'activate')).toBeNull();
    expect(AuthService.verifyPurposeJWT(AuthService.signJWT({ id: 'user-1' }), 'password-reset')).toBeNull();
  });

  it('refuses an expired link token', () => {
    const expired = sign(
      { id: 'user-1', purpose: 'password-reset', exp: Math.floor(Date.now() / 1000) - 60 },
      'test-secret'
    );
    expect(AuthService.verifyPurposeJWT(expired, 'password-reset')).toBeNull();
  });

  it('never accepts an older activation link as a session, but still lets it activate', () => {
    const legacyActivation = AuthService.signJWT({ id: 'user-1', email: 'a@b.co', activated: false });
    expect(AuthService.verifySessionJWT(legacyActivation)).toBeNull();
    expect(AuthService.verifyLegacyActivationJWT(legacyActivation)).toMatchObject({ id: 'user-1' });
    expect(AuthService.verifyLegacyActivationJWT(AuthService.signJWT({ id: 'user-1', activated: true }))).toBeNull();
    expect(AuthService.verifyLegacyActivationJWT('not-a-token')).toBeNull();
  });
});
