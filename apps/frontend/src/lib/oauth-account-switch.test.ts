import { describe, expect, it } from 'vitest';
import { getLogoutLoginUrl } from './oauth-account-switch';

describe('getLogoutLoginUrl', () => {
  it('forwards an exact same-origin OAuth return and switch marker', () => {
    const returnUrl =
      'https://post0.ai/oauth/authorize?client_id=chatgpt&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fconnector%2Foauth%2Fcallback&scope=mcp%3Aread+mcp%3Awrite&state=opaque%2Bstate&extra=first&extra=second';
    const requestUrl = new URL(
      `https://post0.ai/auth/logout?returnUrl=${encodeURIComponent(
        returnUrl
      )}&switchAccount=1`
    );

    const loginUrl = getLogoutLoginUrl(requestUrl);

    expect(loginUrl?.origin).toBe('https://post0.ai');
    expect(loginUrl?.pathname).toBe('/auth/login');
    expect(loginUrl?.searchParams.get('returnUrl')).toBe(returnUrl);
    expect(loginUrl?.searchParams.get('switchAccount')).toBe('1');
  });

  it('does not trigger logout from a query value alone', () => {
    expect(
      getLogoutLoginUrl(
        new URL('https://post0.ai/settings?next=%2Fauth%2Flogout')
      )
    ).toBeNull();
  });

  it('drops cross-origin and non-OAuth return URLs', () => {
    expect(
      getLogoutLoginUrl(
        new URL(
          'https://post0.ai/auth/logout?returnUrl=https%3A%2F%2Fevil.example%2Foauth%2Fauthorize&switchAccount=1'
        )
      )?.href
    ).toBe('https://post0.ai/auth/login');
    expect(
      getLogoutLoginUrl(
        new URL(
          'https://post0.ai/auth/logout?returnUrl=https%3A%2F%2Fpost0.ai%2Fsettings&switchAccount=1'
        )
      )?.href
    ).toBe('https://post0.ai/auth/login');
  });
});
