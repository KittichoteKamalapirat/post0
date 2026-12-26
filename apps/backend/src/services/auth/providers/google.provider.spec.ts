import { GoogleProvider } from './google.provider';
import { google } from 'googleapis';

describe('GoogleProvider', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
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

  it('refuses a token that was issued to another app', async () => {
    jest
      .spyOn(google.auth.OAuth2.prototype, 'getTokenInfo')
      .mockResolvedValue({ aud: 'another-client' } as any);
    const userinfo = jest.spyOn(google, 'oauth2');

    await expect(new GoogleProvider().getUser('access-token')).rejects.toThrow(
      'Google sign-in failed'
    );
    expect(userinfo).not.toHaveBeenCalled();
  });

  it('preserves verified-email and hosted-domain evidence from Google', async () => {
    jest
      .spyOn(google.auth.OAuth2.prototype, 'getTokenInfo')
      .mockResolvedValue({ aud: 'google-client' } as any);
    jest.spyOn(google, 'oauth2').mockReturnValue({
      userinfo: {
        get: jest.fn().mockResolvedValue({
          data: {
            id: 'google-subject',
            email: 'Person@Workspace.Example',
            verified_email: true,
            hd: 'Workspace.Example',
          },
        }),
      },
    } as any);

    await expect(new GoogleProvider().getUser('access-token')).resolves.toEqual(
      {
        namespace: 'https://accounts.google.com',
        subject: 'google-subject',
        email: {
          address: 'person@workspace.example',
          verified: true,
          hostedDomain: 'workspace.example',
          authority: 'authoritative',
          delivery: 'direct',
        },
      }
    );
  });
});
