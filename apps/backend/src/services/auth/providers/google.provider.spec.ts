import { GoogleProvider } from './google.provider';

describe('GoogleProvider', () => {
  beforeEach(() => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    process.env.YOUTUBE_CLIENT_ID = 'google-client';
    process.env.YOUTUBE_CLIENT_SECRET = 'google-secret';
  });

  it('preserves the normal Google consent prompt', () => {
    const url = new URL(new GoogleProvider().generateLink());

    expect(url.searchParams.get('prompt')).toBe('consent');
  });

  it('requires account selection only for the narrow switch marker', () => {
    const provider = new GoogleProvider();

    expect(
      new URL(provider.generateLink({ switchAccount: '1' })).searchParams.get(
        'prompt'
      )
    ).toBe('consent select_account');
    expect(
      new URL(
        provider.generateLink({ switchAccount: 'true' })
      ).searchParams.get('prompt')
    ).toBe('consent');
  });
});
