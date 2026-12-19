import {
  AnalyticsData,
  AuthTokenDetails,
  PendingCheckResponse,
  PostDetails,
  PostResponse,
  SocialProvider,
} from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { Integration } from '@prisma/client';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';
import { PinterestSettingsDto } from '@post0/nestjs-libraries/dtos/posts/providers-settings/pinterest.dto';
import FormData from 'form-data';
import { timer } from '@post0/helpers/utils/timer';
import {
  AnalyticsUnavailable,
  BadBody,
  RefreshToken,
  SocialAbstract,
  ValidityMedia,
} from '@post0/nestjs-libraries/integrations/social.abstract';
import dayjs from 'dayjs';
import { Tool } from '@post0/nestjs-libraries/integrations/tool.decorator';
import { Rules } from '@post0/nestjs-libraries/chat/rules.description.decorator';
import { hasExtension } from '@post0/helpers/utils/has.extension';
import { BadRequestException } from '@nestjs/common';
import { post0CallbackUrl } from './post0-callback-url';
import { DashboardFunction } from '@post0/nestjs-libraries/integrations/dashboard.function.decorator';

const pinterestApiUrl = (path: string): string => {
  const mode = process.env.PINTEREST_API_ENV || 'production';
  if (mode !== 'production' && mode !== 'sandbox') {
    throw new Error(`Invalid PINTEREST_API_ENV: ${mode}`);
  }
  const host =
    mode === 'sandbox' ? 'api-sandbox.pinterest.com' : 'api.pinterest.com';
  return `https://${host}/v5${path}`;
};

// Travels through the workflow history between postPending, checkPostStatus
// and finalizePost - keep it small JSON (the media id and the pin content).
type PinterestPendingData = {
  mediaId: string; // empty for image-only pins (no asynchronous processing)
  message: string;
  settings: {
    link?: string;
    title?: string;
    dominant_color?: string;
    board: string;
  };
  imagePaths: string[];
  coverPath?: string;
  // Arm -> confirm -> publish handshake (same as the Facebook story flow):
  // finalizePost arms without mutating, checkPostStatus witnesses, and only a
  // witnessed attempt runs the create - so a create that dies with an unknown
  // outcome is detected instead of run again (Pinterest has no idempotency
  // key).
  attempting?: boolean;
  confirmed?: boolean;
};

@Rules(
  'Pinterest requires at least one media, if posting a video, you must have two attachment, one for video, one for the cover picture, When posting a video, there can be only one, if posting images, there can be maximum 5'
)
export class PinterestProvider
  extends SocialAbstract
  implements SocialProvider
{
  identifier = 'pinterest';
  name = 'Pinterest';
  isBetweenSteps = false;
  scopes = [
    'boards:read',
    'boards:write',
    'pins:read',
    'pins:write',
    'user_accounts:read',
  ];
  override maxConcurrentJob = 10; // Pinterest limits are per user
  maxLength() {
    return 500;
  }

  dto = PinterestSettingsDto;

  override isConnectable(): boolean {
    return (
      (process.env.PINTEREST_ENABLED ?? 'true') === 'true' &&
      !!process.env.PINTEREST_CLIENT_ID?.trim() &&
      !!process.env.PINTEREST_CLIENT_SECRET?.trim()
    );
  }

  override async checkValidity([firstItem]: Array<ValidityMedia[]>): Promise<
    string | true
  > {
    const videos =
      firstItem?.filter((item) => hasExtension(item.path, 'mp4')) ?? [];
    const pictures =
      firstItem?.filter((item) => !hasExtension(item.path, 'mp4')) ?? [];
    if (process.env.PINTEREST_API_ENV === 'sandbox' && videos.length) {
      return 'Pinterest Sandbox does not support video Pins. Use an image for this test.';
    }
    if ((firstItem?.length ?? 0) === 0) {
      return 'Requires at least one media';
    }
    if ((firstItem?.length ?? 0) > 5) {
      return 'You can only have up to 5 media items';
    }
    if (videos.length && (videos.length !== 1 || pictures.length !== 1)) {
      return 'If posting a video you have to also include a cover image as second media';
    }

    if ((firstItem?.length ?? 0) > 1 && videos.length === 0) {
      const loadAll = await Promise.all(
        firstItem?.map((p) => this.getImageDimensions(p?.path)) ?? []
      );
      const checkAllTheSameWidthHeight = loadAll?.every((p, i, arr) => {
        return p?.width === arr?.[0]?.width && p?.height === arr?.[0]?.height;
      });
      if (!checkAllTheSameWidthHeight) {
        return 'Requires all images to have the same width and height';
      }
    }
    return true;
  }

  editor = 'normal' as const;

  public override handleErrors(body: string):
    | {
        type: 'refresh-token' | 'bad-body' | 'retry';
        value: string;
      }
    | undefined {
    if (body.includes('Your token does not have sufficient permissions')) {
      return {
        type: 'bad-body' as const,
        value:
          'Pinterest needs updated permissions to publish this Pin. Disconnect and reconnect your Pinterest channel in Post0, then try again.',
      };
    }
    if (body.indexOf('constraint: maxItems=5') > -1) {
      return {
        type: 'bad-body' as const,
        value: 'You can upload a maximum of 5 images per post on Pinterest.',
      };
    }
    if (body.indexOf('Something went wrong on our end') > -1) {
      return {
        type: 'retry' as const,
        value:
          'Pinterest reported a temporary error on their side. Please try posting again.',
      };
    }
    if (body.indexOf('Unable to reach the URL') > -1) {
      return {
        type: 'retry' as const,
        value:
          'Pinterest was unable to reach the URL provided. Please check the link and try again.',
      };
    }
    if (body.indexOf("does not match '^") > -1 && body.indexOf("d+$'") > -1) {
      return {
        type: 'bad-body' as const,
        value:
          'The board ID must be a numeric string. Please check the board ID format.',
      };
    }
    if (body.indexOf('Board not found') > -1) {
      return {
        type: 'bad-body' as const,
        value: 'The specified board was not found. Please check the board ID.',
      };
    }
    if (body.indexOf('You are not permitted to access that resource') > -1) {
      return {
        type: 'bad-body' as const,
        value:
          'The connected Pinterest account is not permitted to post to this board. Please check the board ID and that the account owns or can write to the board.',
      };
    }
    if (body.indexOf('cover_image_url or cover_image_content_type') > -1) {
      return {
        type: 'bad-body' as const,
        value:
          'When uploading a video, you must add also an image to be used as a cover image.',
      };
    }

    return undefined;
  }

  async refreshToken(refreshToken: string): Promise<AuthTokenDetails> {
    const tokenResponse = await fetch(pinterestApiUrl('/oauth/token'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(
          `${process.env.PINTEREST_CLIENT_ID}:${process.env.PINTEREST_CLIENT_SECRET}`
        ).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        scope: this.scopes.join(','),
        redirect_uri: post0CallbackUrl('pinterest'),
      }),
    });
    const token = await this.readPinterestResponse(tokenResponse);
    const { access_token, expires_in, refresh_token } = token;
    if (!access_token || !expires_in) {
      throw new Error(
        'Pinterest refresh response did not include an access token or expiry'
      );
    }

    return {
      ...(await this.readProfile(access_token)),
      accessToken: access_token,
      refreshToken: refresh_token || refreshToken,
      expiresIn: expires_in,
    };
  }

  private async readProfile(accessToken: string) {
    const profileResponse = await fetch(pinterestApiUrl('/user_account'), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const { id, profile_image, username, business_name } =
      await this.readPinterestResponse(profileResponse);
    if (!id || !username) {
      throw new Error(
        'Pinterest profile response did not include an id or username'
      );
    }

    return {
      id,
      name: business_name?.trim() || username,
      picture: profile_image || '',
      username,
    };
  }

  async channelInformation(accessToken: string) {
    const { name, picture, username } = await this.readProfile(accessToken);
    return { name, picture, username };
  }

  async generateAuthUrl() {
    if (!this.isConnectable()) {
      throw new BadRequestException(
        'Pinterest connection is not enabled or its OAuth credentials are missing'
      );
    }
    const state = makeSecureId(6);
    return {
      url: `https://www.pinterest.com/oauth/?client_id=${
        process.env.PINTEREST_CLIENT_ID
      }&redirect_uri=${encodeURIComponent(
        post0CallbackUrl('pinterest')
      )}&response_type=code&scope=${encodeURIComponent(
        this.scopes.join(',')
      )}&state=${state}`,
      codeVerifier: makeSecureId(10),
      state,
    };
  }

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh: string;
  }) {
    const tokenResponse = await fetch(pinterestApiUrl('/oauth/token'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(
          `${process.env.PINTEREST_CLIENT_ID}:${process.env.PINTEREST_CLIENT_SECRET}`
        ).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: post0CallbackUrl('pinterest'),
      }),
    });
    const { access_token, refresh_token, expires_in, scope } =
      await this.readPinterestResponse(tokenResponse);
    if (!access_token || !refresh_token || !expires_in || !scope) {
      throw new Error(
        'Pinterest authorization response is missing required token fields'
      );
    }

    this.checkScopes(this.scopes, scope);

    return {
      ...(await this.readProfile(access_token)),
      accessToken: access_token,
      refreshToken: refresh_token,
      expiresIn: expires_in,
    };
  }

  @Tool({ description: 'List of boards', dataSchema: [] })
  async boards(accessToken: string) {
    const boards: { name: string; id: string }[] = [];
    let bookmark: string | undefined;
    do {
      const url = new URL(pinterestApiUrl('/boards'));
      url.searchParams.set('page_size', '250');
      if (bookmark) url.searchParams.set('bookmark', bookmark);
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      // An expired access token: let the caller refresh it and call again,
      // like this.fetch does for every other Pinterest request.
      if (response.status === 401) {
        throw new RefreshToken(
          this.identifier,
          '{}',
          '{}',
          'Pinterest access token expired'
        );
      }
      const page = await this.readPinterestResponse(response);
      if (!Array.isArray(page.items)) {
        throw new Error('Pinterest boards response did not include items');
      }
      boards.push(
        ...page.items.map((item: any) => ({ name: item.name, id: item.id }))
      );
      bookmark = page.bookmark || undefined;
    } while (bookmark);
    return boards;
  }

  @DashboardFunction()
  async createBoard(
    accessToken: string,
    input: unknown
  ): Promise<
    | { id: string; name: string }
    | { error: 'invalid-name' | 'authorization' | 'create-failed' }
  > {
    if (
      typeof input !== 'object' ||
      input === null ||
      !('name' in input) ||
      typeof input.name !== 'string' ||
      !input.name.trim()
    ) {
      return { error: 'invalid-name' };
    }

    try {
      const response = await fetch(pinterestApiUrl('/boards'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: input.name.trim(), privacy: 'PUBLIC' }),
      });
      // Pinterest rejects an expired token before writing anything, so the
      // caller can refresh it and call again without a duplicate board.
      if (response.status === 401) {
        throw new RefreshToken(
          this.identifier,
          '{}',
          '{}',
          'Pinterest access token expired'
        );
      }
      if (response.status === 403) {
        return { error: 'authorization' };
      }
      if (!response.ok) {
        return { error: 'create-failed' };
      }
      const board = await response.json();
      if (
        typeof board?.id !== 'string' ||
        !/^\d+$/.test(board.id) ||
        typeof board?.name !== 'string' ||
        !board.name.trim()
      ) {
        return { error: 'create-failed' };
      }
      return { id: board.id, name: board.name };
    } catch (err) {
      if (err instanceof RefreshToken) throw err;
      return { error: 'create-failed' };
    }
  }

  private async readPinterestResponse(response: Response): Promise<any> {
    const body = await response.json();
    if (!response.ok) {
      throw new Error(
        `Pinterest API error ${response.status}: ${
          body?.message || body?.error || 'Unknown error'
        }`
      );
    }
    return body;
  }

  async postPending(
    id: string,
    accessToken: string,
    postDetails: PostDetails<PinterestSettingsDto>[]
  ): Promise<PostResponse[]> {
    let mediaId = '';
    const findMp4 = postDetails?.[0]?.media?.find((p) =>
      hasExtension(p.path, 'mp4')
    );
    const picture = postDetails?.[0]?.media?.find(
      (p) => !hasExtension(p.path, 'mp4')
    );

    // Upload the video now; the processing wait moves to checkPostStatus and
    // the pin itself is only created by finalizePost, so nothing here is
    // irreversible - a failure leaves only an orphaned media upload.
    if (findMp4) {
      const { upload_url, media_id, upload_parameters } = await (
        await this.fetch(pinterestApiUrl('/media'), {
          method: 'POST',
          body: JSON.stringify({
            media_type: 'video',
          }),
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
        })
      ).json();

      const { data } = await this.getSsrfSafeAxios().get(findMp4.path, {
        responseType: 'stream',
      });

      const formData = Object.keys(upload_parameters)
        .filter((f) => f)
        .reduce((acc, key) => {
          acc.append(key, upload_parameters[key]);
          return acc;
        }, new FormData());

      formData.append('file', data);
      await this.getSsrfSafeAxios().post(upload_url, formData);

      mediaId = media_id;
    }

    return [
      {
        id: postDetails?.[0]?.id,
        releaseURL: '',
        postId: '',
        status: 'pending',
        pendingData: {
          mediaId,
          message: postDetails?.[0]?.message,
          settings: {
            link: postDetails?.[0]?.settings.link,
            title: postDetails?.[0]?.settings.title,
            dominant_color: postDetails?.[0]?.settings.dominant_color,
            board: postDetails?.[0]?.settings.board,
          },
          imagePaths: (postDetails?.[0]?.media || []).map((m) => m.path),
          coverPath: picture?.path,
        } as PinterestPendingData,
      },
    ];
  }

  override async checkPostStatus(
    accessToken: string,
    pendingData: PinterestPendingData,
    integration: Integration
  ): Promise<PendingCheckResponse> {
    // A confirmed create attempt died without reporting its result: Pinterest
    // gives no way to ask whether that pin was created, so never run the
    // create again - stop with an explicit warning instead.
    if (pendingData.attempting && pendingData.confirmed) {
      throw new BadBody(
        'pinterest',
        JSON.stringify({}),
        {} as any,
        'Pinterest may have already published this pin, please check your account before posting again to avoid duplicates'
      );
    }

    // witness the armed create so finalizePost knows the attempt is uniquely
    // accounted for before it mutates anything
    const witness = (): PendingCheckResponse =>
      pendingData.attempting && !pendingData.confirmed
        ? {
            status: 'ready',
            pendingData: { ...pendingData, confirmed: true },
          }
        : { status: 'ready', pendingData };

    // Image-only pins have no asynchronous processing step.
    if (!pendingData.mediaId) {
      return witness();
    }

    let mediafile: { status?: string };
    try {
      mediafile = await (
        await this.fetch(
          pinterestApiUrl('/media/' + pendingData.mediaId),
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
          '',
          0,
          true
        )
      ).json();
    } catch (err) {
      if (err instanceof RefreshToken) {
        throw err;
      }

      // Transient status-check error: the media may finish processing just
      // fine, keep polling - if Pinterest stays broken the workflow exhausts
      // its checks and warns the user properly.
      return { status: 'pending', pendingData };
    }

    if (mediafile.status === 'failed') {
      throw new BadBody(
        'pinterest',
        JSON.stringify({}),
        {} as any,
        'The file is corrupted and cannot be uploaded'
      );
    }

    if (mediafile.status !== 'succeeded') {
      return { status: 'pending', pendingData };
    }

    return witness();
  }

  override async finalizePost(
    accessToken: string,
    pendingData: PinterestPendingData,
    integration: Integration
  ): Promise<PendingCheckResponse> {
    // Create with an arm -> confirm -> publish handshake: the create only runs
    // after checkPostStatus witnessed the intent, so a run that dies
    // mid-create is detectable and the pin is never published twice.
    if (!pendingData.attempting || !pendingData.confirmed) {
      // Image pins make no API call before the create, so an expired token
      // would 401 there and the refresh retry would hit the armed state as a
      // false duplicate: probe the token read-only before arming instead.
      await this.fetch(pinterestApiUrl('/user_account'), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      return {
        status: 'pending',
        pendingData: { ...pendingData, attempting: true, confirmed: false },
      };
    }

    const mapImages = (pendingData.imagePaths || []).map((path) => ({ path }));

    const { id: pId } = await (
      await this.fetch(pinterestApiUrl('/pins'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...(pendingData.settings.link
            ? { link: pendingData.settings.link }
            : {}),
          ...(pendingData.settings.title
            ? { title: pendingData.settings.title }
            : {}),
          description: pendingData.message,
          ...(pendingData.settings.dominant_color
            ? { dominant_color: pendingData.settings.dominant_color }
            : {}),
          board_id: pendingData.settings.board,
          media_source: pendingData.mediaId
            ? {
                source_type: 'video_id',
                media_id: pendingData.mediaId,
                cover_image_url: pendingData.coverPath,
              }
            : mapImages?.length === 1
            ? {
                source_type: 'image_url',
                url: mapImages?.[0]?.path,
              }
            : {
                source_type: 'multiple_image_urls',
                items: mapImages.map((m) => ({
                  url: m.path,
                })),
              },
        }),
      })
    ).json();

    return {
      status: 'completed',
      postId: pId,
      releaseURL: `https://www.pinterest.com/pin/${pId}`,
    };
  }

  // Old blocking behavior, kept for workflow versions before v1.0.6 that still
  // run and don't know how to resolve a `pending` response - they wait for the
  // processing and create the pin inside the activity like before.
  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<PinterestSettingsDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [response] = await this.postPending(id, accessToken, postDetails);

    let pendingData = response.pendingData;
    const started = Date.now();

    // eslint-disable-next-line no-constant-condition
    while (true) {
      // Cap below the 10-minute activity timeout of the old workflows using
      // this method: failing here is safe (the pin is only created once the
      // media is ready), timing the activity out is not - a retried activity
      // would upload and publish again.
      if (Date.now() - started > 8 * 60 * 1000) {
        throw new BadBody(
          'pinterest',
          JSON.stringify({}),
          {} as any,
          'The file took too long to process, please try again'
        );
      }

      const check = await this.checkPostStatus(
        accessToken,
        pendingData,
        integration
      );

      if (check.status === 'pending') {
        pendingData = check.pendingData;
        await timer(20000);
        continue;
      }

      const result =
        check.status === 'ready'
          ? await this.finalizePost(accessToken, check.pendingData, integration)
          : check;

      if (result.status === 'completed') {
        return [
          {
            id: response.id,
            postId: result.postId,
            releaseURL: result.releaseURL,
            status: 'success',
          },
        ];
      }

      // finalize only armed the handshake (nothing to wait for), loop straight
      // into the witnessing check
      pendingData = result.pendingData;
    }
  }

  async analytics(
    id: string,
    accessToken: string,
    date: number
  ): Promise<AnalyticsData[]> {
    const until = dayjs().format('YYYY-MM-DD');
    // Pinterest analytics only cover the last 90 days (89 for a UTC safety margin)
    const since = dayjs()
      .subtract(Math.min(date, 89), 'day')
      .format('YYYY-MM-DD');

    const response = await fetch(
      pinterestApiUrl(
        `/user_account/analytics?start_date=${since}&end_date=${until}`
      ),
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );
    const body = await response.json();
    if (response.status === 400 && body.code === 3022) {
      throw new AnalyticsUnavailable(
        'Pinterest analytics are unavailable in Sandbox. Use a production Pinterest connection to view analytics.'
      );
    }
    if (!response.ok) {
      throw new Error('Pinterest analytics request failed');
    }
    const {
      all: { daily_metrics },
    } = body;

    return daily_metrics.reduce(
      (acc: any, item: any) => {
        if (typeof item.metrics.PIN_CLICK_RATE !== 'undefined') {
          acc[0].data.push({
            date: item.date,
            total: item.metrics.PIN_CLICK_RATE,
          });

          acc[1].data.push({
            date: item.date,
            total: item.metrics.IMPRESSION,
          });

          acc[2].data.push({
            date: item.date,
            total: item.metrics.PIN_CLICK,
          });

          acc[3].data.push({
            date: item.date,
            total: item.metrics.ENGAGEMENT,
          });

          acc[4].data.push({
            date: item.date,
            total: item.metrics.SAVE,
          });
        }

        return acc;
      },
      [
        { label: 'Pin click rate', data: [] as any[] },
        { label: 'Impressions', data: [] as any[] },
        { label: 'Pin Clicks', data: [] as any[] },
        { label: 'Engagement', data: [] as any[] },
        { label: 'Saves', data: [] as any[] },
      ]
    );
  }

  async postAnalytics(
    integrationId: string,
    accessToken: string,
    postId: string,
    date: number
  ): Promise<AnalyticsData[]> {
    const today = dayjs().format('YYYY-MM-DD');
    // Pinterest only serves pin analytics for the last 90 days (89 for a UTC safety margin)
    const since = dayjs().subtract(89, 'day').format('YYYY-MM-DD');

    try {
      // Fetch pin analytics from Pinterest API
      const response = await fetch(
        pinterestApiUrl(
          `/pins/${postId}/analytics?start_date=${since}&end_date=${today}&metric_types=IMPRESSION,PIN_CLICK,OUTBOUND_CLICK,SAVE`
        ),
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const data = await response.json();

      if (!data || !data.all) {
        return [];
      }

      const result: AnalyticsData[] = [];
      const metrics = data.all;

      // The requested metric types are period metrics: Pinterest returns them
      // in summary_metrics, never in lifetime_metrics (that only ever carries
      // TOTAL_COMMENTS / TOTAL_REACTIONS).
      if (metrics.summary_metrics) {
        const summaryMetrics = metrics.summary_metrics;

        if (summaryMetrics.IMPRESSION !== undefined) {
          result.push({
            label: 'Impressions',
            percentageChange: 0,
            data: [{ total: String(summaryMetrics.IMPRESSION), date: today }],
          });
        }

        if (summaryMetrics.PIN_CLICK !== undefined) {
          result.push({
            label: 'Pin Clicks',
            percentageChange: 0,
            data: [{ total: String(summaryMetrics.PIN_CLICK), date: today }],
          });
        }

        if (summaryMetrics.OUTBOUND_CLICK !== undefined) {
          result.push({
            label: 'Outbound Clicks',
            percentageChange: 0,
            data: [
              { total: String(summaryMetrics.OUTBOUND_CLICK), date: today },
            ],
          });
        }

        if (summaryMetrics.SAVE !== undefined) {
          result.push({
            label: 'Saves',
            percentageChange: 0,
            data: [{ total: String(summaryMetrics.SAVE), date: today }],
          });
        }
      }

      result.push(
        ...(await this.videoPinAnalytics(accessToken, postId, since, today))
      );

      return result;
    } catch (err) {
      console.error('Error fetching Pinterest post analytics:', err);
      return [];
    }
  }

  // Video Pin metrics, in their own request so an image Pin (which has none)
  // never costs the main metrics. Pinterest reports average watch time in
  // milliseconds.
  private async videoPinAnalytics(
    accessToken: string,
    postId: string,
    since: string,
    today: string
  ): Promise<AnalyticsData[]> {
    const metrics = await fetch(
      pinterestApiUrl(
        `/pins/${postId}/analytics?start_date=${since}&end_date=${today}&metric_types=VIDEO_START,VIDEO_10S_VIEW,QUARTILE_95_PERCENT_VIEW,VIDEO_AVG_WATCH_TIME`
      ),
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    )
      .then((response) => response.json())
      .then((body) => body?.all?.summary_metrics)
      .catch(() => undefined);

    if (typeof metrics?.VIDEO_START !== 'number') {
      return [];
    }

    const labels: Record<string, string> = {
      VIDEO_START: 'Video Starts',
      VIDEO_10S_VIEW: '10s Views',
      QUARTILE_95_PERCENT_VIEW: '95% Completions',
      VIDEO_AVG_WATCH_TIME: 'Avg Watch Time (s)',
    };
    return Object.entries(labels)
      .filter(([metric]) => typeof metrics[metric] === 'number')
      .map(([metric, label]) => ({
        label,
        percentageChange: 0,
        data: [
          {
            total: String(
              metric === 'VIDEO_AVG_WATCH_TIME'
                ? Math.round(metrics[metric] / 100) / 10
                : metrics[metric]
            ),
            date: today,
          },
        ],
      }));
  }
}
