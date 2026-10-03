import { BadBody } from '@gitroom/nestjs-libraries/integrations/social.abstract';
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

  it('rejects a non-ok TikTok response', async () => {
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
    ).rejects.toBeInstanceOf(BadBody);
  });
});
