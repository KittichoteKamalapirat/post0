import {
  BadBody,
  NotEnoughScopes,
  RefreshToken,
} from '@post0/nestjs-libraries/integrations/social.abstract';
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

  it('reports can_post false when TikTok says the creator cannot post now', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {},
          error: {
            code: 'spam_risk_too_many_posts',
            message: 'The user has reached the daily post limit.',
            log_id: 'log-id',
          },
        }),
        { status: 200 }
      )
    );

    await expect(
      new TiktokProvider().creatorInfo('access-token')
    ).resolves.toEqual({ can_post: false, privacy_level_options: [] });
  });

  it('asks for a token refresh when TikTok says the token is invalid', async () => {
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

  it('rejects a non-ok TikTok response', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {},
          error: {
            code: 'scope_not_authorized',
            message: 'The user did not authorize the scope.',
            log_id: 'log-id',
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

describe('TiktokProvider publish-time creator check', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const directPost = (privacy_level: string) =>
    ({
      id: 'post-id',
      message: 'caption',
      media: [{ path: 'https://media.post0.ai/video.mp4' }],
      settings: {
        content_posting_method: 'DIRECT_POST',
        privacy_level,
      },
    }) as any;

  const mockCreatorInfo = (body: object) =>
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

  it('stops a scheduled post when the creator can no longer post', async () => {
    mockCreatorInfo({
      data: {},
      error: { code: 'spam_risk_too_many_posts', message: '', log_id: 'x' },
    });

    await expect(
      new TiktokProvider().postPending(
        'id',
        'access-token',
        [directPost('SELF_ONLY')],
        {} as any
      )
    ).rejects.toMatchObject({
      message:
        'TikTok says this account cannot publish another post right now. Please try again later.',
    });
  });

  it.each(['comment', 'duet', 'stitch'])('stops when %s permissions changed', async interaction => {
    const fetch = mockCreatorInfo({
      data: { privacy_level_options: ['SELF_ONLY'], [interaction + '_disabled']: true },
      error: { code: 'ok' },
    });
    const post = directPost('SELF_ONLY');
    post.settings[interaction] = true;
    await expect(new TiktokProvider().postPending('id', 'token', [post], {} as any))
      .rejects.toBeInstanceOf(BadBody);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not initiate an upload when fresh creator permissions are unavailable', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Offline'));
    await expect(new TiktokProvider().postPending('id', 'token', [directPost('SELF_ONLY')], {} as any))
      .rejects.toThrow('Offline');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops a scheduled post whose audience is no longer offered', async () => {
    mockCreatorInfo({
      data: {
        creator_nickname: 'Creator',
        privacy_level_options: ['FOLLOWER_OF_CREATOR', 'SELF_ONLY'],
      },
      error: { code: 'ok', message: '', log_id: 'x' },
    });

    await expect(
      new TiktokProvider().postPending(
        'id',
        'access-token',
        [directPost('PUBLIC_TO_EVERYONE')],
        {} as any
      )
    ).rejects.toBeInstanceOf(BadBody);
  });
});

describe('TikTok publication links', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves the exact 64-bit video ID after moderation', async () => {
    const provider = new TiktokProvider();
    const request = jest
      .spyOn(provider as any, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ data: { status: 'PUBLISH_COMPLETE' } })
      )
      .mockResolvedValueOnce(
        new Response(
          '{"data":{"status":"PUBLISH_COMPLETE","publicaly_available_post_id":[7491234567890123456]}}'
        )
      );
    const lookup = () =>
      provider.resolveReleaseId(
        'token',
        'v_pub_file~123',
        { profile: 'creator' } as any,
        {},
        'https://www.tiktok.com/@creator'
      );
    expect(await lookup()).toEqual({ pending: true });
    expect(await lookup()).toEqual({
      postId: '7491234567890123456',
      releaseURL: 'https://www.tiktok.com/@creator/video/7491234567890123456',
    });
    expect(request.mock.calls[0][0]).toContain('/publish/status/fetch/');
  });
});
