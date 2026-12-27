import { AuthService } from './auth.service';

describe('AuthService.issuedBefore', () => {
  const date = new Date('2026-12-27T10:00:00.500Z');
  const seconds = Math.floor(date.getTime() / 1000);

  it.each([
    ['no date on the user', { iat: 1 }, null, false],
    ['signed earlier', { iat: seconds - 1 }, date, true],
    ['signed in the same second', { iat: seconds }, date, false],
    ['signed later', { iat: seconds + 60 }, date, false],
    ['a token without iat', {}, date, true],
  ])('%s', (_name, payload, when, expected) => {
    expect(AuthService.issuedBefore(payload, when)).toBe(expected);
  });
});
