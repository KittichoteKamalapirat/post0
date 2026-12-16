import {
  BadBody,
  NotEnoughScopes,
  RefreshToken,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { TiktokProvider } from './tiktok.provider';

describe('TiktokProvider creator info', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('allows posting when TikTok omits can_post from a successful response', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            creator_avatar_url: 'https://example.com/avatar.jpeg',
            creator_username: 'creator',
            creator_nickname: 'Creator',
            privacy_level_options: [
              'PUBLIC_TO_EVERYONE',
              'MUTUAL_FOLLOW_FRIENDS',
              'SELF_ONLY',
            ],
            comment_disabled: false,
            duet_disabled: false,
            stitch_disabled: false,
            max_video_post_duration_sec: 600,
          },
          error: {
            code: 'ok',
            message: '',
            log_id: 'log-id',
          },
        }),
        { status: 200 }
      )
    );

    await expect(
      new TiktokProvider().creatorInfo('access-token')
    ).resolves.toEqual({
      creator_avatar_url: 'https://example.com/avatar.jpeg',
      creator_username: 'creator',
      creator_nickname: 'Creator',
      privacy_level_options: [
        'PUBLIC_TO_EVERYONE',
        'MUTUAL_FOLLOW_FRIENDS',
        'SELF_ONLY',
      ],
      comment_disabled: false,
      duet_disabled: false,
      stitch_disabled: false,
      max_video_post_duration_sec: 600,
      can_post: true,
    });
  });

  it('preserves an explicit can_post false value', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            can_post: false,
            privacy_level_options: ['SELF_ONLY'],
          },
          error: {
            code: 'ok',
            message: '',
            log_id: 'log-id',
          },
        }),
        { status: 200 }
      )
    );

    await expect(
      new TiktokProvider().creatorInfo('access-token')
    ).resolves.toEqual(
      expect.objectContaining({
        can_post: false,
      })
    );
  });

  it('requests a token refresh for an invalid token in a successful HTTP response', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {},
          error: {
            code: 'access_token_invalid',
            message: 'The access token is invalid.',
            log_id: 'log-id',
          },
        }),
        { status: 200 }
      )
    );

    await expect(
      new TiktokProvider().creatorInfo('access-token')
    ).rejects.toBeInstanceOf(RefreshToken);
  });

  it('requests a token refresh when TikTok rejects the creator info token', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'access_token_invalid',
            message: 'The access token is invalid.',
          },
        }),
        { status: 401 }
      )
    );

    await expect(
      new TiktokProvider().creatorInfo('access-token')
    ).rejects.toBeInstanceOf(RefreshToken);
  });

  it('keeps non-authentication creator info errors as posting errors', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'scope_not_authorized',
            message: 'Permission unavailable.',
          },
        }),
        { status: 200 }
      )
    );

    await expect(
      new TiktokProvider().creatorInfo('access-token')
    ).rejects.toBeInstanceOf(BadBody);
  });
});

describe('TiktokProvider authentication', () => {
  const originalFrontendUrl = process.env.FRONTEND_URL;
  const originalClientId = process.env.TIKTOK_CLIENT_ID;
  const originalClientSecret = process.env.TIKTOK_CLIENT_SECRET;

  beforeEach(() => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    process.env.TIKTOK_CLIENT_ID = 'client-key';
    process.env.TIKTOK_CLIENT_SECRET = 'client-secret';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env.FRONTEND_URL = originalFrontendUrl;
    process.env.TIKTOK_CLIENT_ID = originalClientId;
    process.env.TIKTOK_CLIENT_SECRET = originalClientSecret;
  });

  it('uses the web token exchange and accepts normalized granted scopes', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: 'access-token',
            refresh_token: 'refresh-token',
            scope:
              'video.list, user.info.basic, video.publish, video.upload, user.info.profile, user.info.stats',
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              user: {
                avatar_url: 'https://example.com/avatar.jpeg',
                display_name: 'Creator',
                open_id: 'open-id',
                username: 'creator',
              },
            },
          }),
          { status: 200 }
        )
      );

    await expect(
      new TiktokProvider().authenticate({
        code: 'authorization-code',
        codeVerifier: 'state-is-not-a-pkce-verifier',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      })
    );

    const tokenRequest = fetchMock.mock.calls[0][1];
    expect(String(tokenRequest?.body)).not.toContain('code_verifier');
  });

  it('surfaces a TikTok token error before checking scopes', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: 'invalid_grant',
          error_description: 'Authorization code is expired.',
        }),
        { status: 200 }
      )
    );

    await expect(
      new TiktokProvider().authenticate({
        code: 'expired-code',
        codeVerifier: 'state',
      })
    ).rejects.toEqual(
      expect.objectContaining<NotEnoughScopes>({
        message: 'TikTok authorization failed: Authorization code is expired.',
      })
    );
  });
});
