import {
  AuthTokenDetails,
  LinkInformation,
  PostDetails,
  PostResponse,
  SocialProvider,
} from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';
import dayjs from 'dayjs';
import {
  SocialAbstract,
  ValidityMedia,
} from '@post0/nestjs-libraries/integrations/social.abstract';
import { InstagramDto } from '@post0/nestjs-libraries/dtos/posts/providers-settings/instagram.dto';
import { InstagramProvider } from '@post0/nestjs-libraries/integrations/social/instagram.provider';
import { META_GRAPH_API_VERSION } from '@post0/nestjs-libraries/integrations/social/facebook.provider';
import { Integration } from '@prisma/client';
import { Rules } from '@post0/nestjs-libraries/chat/rules.description.decorator';
import {
  asText,
  coverOn,
  followRedirects,
  isPlainWebUrl,
  linkLookupSignal,
  readMetaTags,
  readPublicUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';

const instagramProvider = new InstagramProvider();

const INSTAGRAM_HOSTS = ['instagram.com', 'www.instagram.com'];
const INSTAGRAM_IMAGE_HOSTS = ['cdninstagram.com', 'fbcdn.net'];
const INSTAGRAM_POST_KINDS = ['reel', 'reels', 'p', 'tv'];
const INSTAGRAM_PAGE_BYTES = 256 * 1024;

// What an Instagram link points to: a reel or post, optionally behind the
// username, or a share link that has to be followed to find out. Instagram
// opens every kind of post under /p/, so a post has one address here.
const instagramLink = (
  url: URL
): { url: string; share: boolean } | undefined => {
  if (!isPlainWebUrl(url) || !INSTAGRAM_HOSTS.includes(url.hostname)) {
    return undefined;
  }

  const path = url.pathname.split('/').filter(Boolean);
  const code = /^[A-Za-z0-9_-]{4,40}$/;
  if (path[0] === 'share') {
    const [, kind, id] = path.length === 3 ? path : [path[0], '', path[1]];
    return path.length >= 2 &&
      path.length <= 3 &&
      (!kind || INSTAGRAM_POST_KINDS.includes(kind)) &&
      code.test(id)
      ? {
          url: `https://www.instagram.com/share/${
            kind ? `${kind}/` : ''
          }${id}/`,
          share: true,
        }
      : undefined;
  }

  const [kind, id] =
    path.length === 3 && /^[A-Za-z0-9._]{1,30}$/.test(path[0])
      ? path.slice(1)
      : path.length === 2
      ? path
      : [];
  return INSTAGRAM_POST_KINDS.includes(kind) && code.test(id)
    ? {
        url: `https://www.instagram.com/p/${id}/`,
        share: false,
      }
    : undefined;
};

// "Name on Instagram: "caption"", what a public post answers as its title.
// The login page has no such title, so it never counts as a post.
const instagramTitle = (value: string | undefined) =>
  value?.trim().match(/^(.+?) on Instagram(?:: "([\s\S]*)")?$/);

@Rules(
  "Instagram should have at least one attachment, if it's a story, it can have only one picture"
)
export class InstagramStandaloneProvider
  extends SocialAbstract
  implements SocialProvider
{
  identifier = 'instagram-standalone';
  name = 'Instagram';
  isBetweenSteps = false;
  refreshCron = true;
  scopes = [
    'instagram_business_basic',
    'instagram_business_content_publish',
    'instagram_business_manage_comments',
    'instagram_business_manage_insights',
  ];
    override maxConcurrentJob = 200; // Instagram standalone has stricter limits
  dto = InstagramDto;

  editor = 'normal' as const;
  gradeAccount = true;
  viewMilestones = true;
  // Meta refuses a longer comment
  replyMaxLength = 300;
  maxLength() {
    return 2200;
  }

  override async checkValidity(
    [firstPost]: Array<ValidityMedia[]>,
    settings: any
  ): Promise<string | true> {
    if (!firstPost?.length) {
      return 'Should have at least one media';
    }
    if (this.assetBoolean(settings?.is_trial_reel)) {
      if ((firstPost?.length ?? 0) > 1) {
        return 'Trial Reels can only have one video';
      }
      const hasVideo = firstPost?.some(
        (f) => (f?.path?.indexOf?.('mp4') ?? -1) > -1
      );
      if (!hasVideo) {
        return 'Trial Reels must be a video';
      }
    }
    if (firstPost?.some((f) => (f?.alt?.length ?? 0) > 1000)) {
      return 'Instagram alt text can be up to 1000 characters';
    }
    return instagramProvider.checkFeedAspectRatio(firstPost, settings);
  }

  public override handleErrors(
    body: string,
    status: number
  ):
    | {
        type: 'refresh-token' | 'bad-body' | 'retry' | 'disconnect';
        value: string;
      }
    | undefined {
    return instagramProvider.handleErrors(body, status);
  }

  async refreshToken(refresh_token: string): Promise<AuthTokenDetails> {
    const { access_token } = await (
      await fetch(
        `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${refresh_token}`
      )
    ).json();

    const {
      user_id,
      name,
      username,
      profile_picture_url = '',
    } = await (
      await fetch(
        `https://graph.instagram.com/${META_GRAPH_API_VERSION}/me?fields=user_id,username,name,profile_picture_url&access_token=${access_token}`
      )
    ).json();

    return {
      id: user_id,
      name,
      accessToken: access_token,
      refreshToken: access_token,
      expiresIn: dayjs().add(58, 'days').unix() - dayjs().unix(),
      picture: profile_picture_url || '',
      username,
    };
  }

  async channelInformation(accessToken: string) {
    const { name, username, profile_picture_url } = await (
      await fetch(
        `https://graph.instagram.com/${META_GRAPH_API_VERSION}/me?fields=username,name,profile_picture_url&access_token=${accessToken}`
      )
    ).json();

    return {
      name: name || username,
      picture: profile_picture_url || '',
      username,
    };
  }

  async linkInformation(url: URL): Promise<LinkInformation | undefined> {
    const link = instagramLink(url);
    if (!link) {
      return undefined;
    }

    const signal = linkLookupSignal();
    let post = link;
    if (link.share) {
      const target = await followRedirects(
        new URL(link.url),
        (next) => !!instagramLink(next),
        signal
      );
      const resolved = target && instagramLink(target);
      // a share link that does not lead to a post is kept as it is, which is
      // also what happens when Instagram asks to log in first
      if (!resolved || resolved.share) {
        return { url: link.url };
      }
      post = resolved;
    }

    // Instagram has no public API for a link. The page of a public post names
    // itself in its Open Graph tags, the same way a chat app shows a preview.
    const page = await readPublicUrl(post.url, {
      signal,
      maxBytes: INSTAGRAM_PAGE_BYTES,
      accept: 'text/html',
    });
    const tags =
      page?.status === 200
        ? readMetaTags(page.body.toString('utf8'))
        : undefined;
    const title = instagramTitle(tags?.get('og:title'));
    if (!tags || !title) {
      return { url: post.url };
    }

    return {
      url: post.url,
      title: asText(title[2]),
      author: asText(title[1]),
      cover: coverOn(tags.get('og:image'), INSTAGRAM_IMAGE_HOSTS, true),
    };
  }

  async generateAuthUrl() {
    const state = makeSecureId(6);
    return {
      url:
        `https://www.instagram.com/oauth/authorize?enable_fb_login=0&client_id=${
          process.env.INSTAGRAM_APP_ID
        }&redirect_uri=${encodeURIComponent(
          `${
            process?.env.FRONTEND_URL?.indexOf('https') == -1
              ? `https://redirectmeto.com/${process?.env.FRONTEND_URL}`
              : `${process?.env.FRONTEND_URL}`
          }/integrations/social/instagram-standalone`
        )}&response_type=code&scope=${encodeURIComponent(
          this.scopes.join(',')
        )}` + `&state=${state}`,
      codeVerifier: makeSecureId(10),
      state,
    };
  }

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh: string;
  }) {
    const formData = new FormData();
    formData.append('client_id', process.env.INSTAGRAM_APP_ID!);
    formData.append('client_secret', process.env.INSTAGRAM_APP_SECRET!);
    formData.append('grant_type', 'authorization_code');
    formData.append(
      'redirect_uri',
      `${
        process?.env.FRONTEND_URL?.indexOf('https') == -1
          ? `https://redirectmeto.com/${process?.env.FRONTEND_URL}`
          : `${process?.env.FRONTEND_URL}`
      }/integrations/social/instagram-standalone`
    );
    formData.append('code', params.code);

    const getAccessToken = await (
      await fetch('https://api.instagram.com/oauth/access_token', {
        method: 'POST',
        body: formData,
      })
    ).json();

    if (!getAccessToken.access_token) {
      console.error(
        'Instagram standalone token exchange failed:',
        JSON.stringify(getAccessToken)
      );
      throw new Error(
        getAccessToken.error_message || 'Instagram token exchange failed'
      );
    }

    const { access_token, expires_in, ...all } = await (
      await fetch(
        'https://graph.instagram.com/access_token' +
          '?grant_type=ig_exchange_token' +
          `&client_id=${process.env.INSTAGRAM_APP_ID}` +
          `&client_secret=${process.env.INSTAGRAM_APP_SECRET}` +
          `&access_token=${getAccessToken.access_token}`
      )
    ).json();

    this.checkScopes(this.scopes, getAccessToken.permissions);

    const { user_id, name, username, profile_picture_url } = await (
      await fetch(
        `https://graph.instagram.com/${META_GRAPH_API_VERSION}/me?fields=user_id,username,name,profile_picture_url&access_token=${access_token}`
      )
    ).json();

    return {
      id: user_id,
      name,
      accessToken: access_token,
      refreshToken: access_token,
      expiresIn: dayjs().add(58, 'days').unix() - dayjs().unix(),
      picture: profile_picture_url,
      username,
    };
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<InstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    return instagramProvider.post(
      id,
      accessToken,
      postDetails,
      integration,
      'graph.instagram.com'
    );
  }

  async postPending(
    id: string,
    accessToken: string,
    postDetails: PostDetails<InstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    return instagramProvider.postPending(
      id,
      accessToken,
      postDetails,
      integration,
      'graph.instagram.com'
    );
  }

  // the graph domain travels inside pendingData, so these are pure delegations
  override async checkPostStatus(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ) {
    return instagramProvider.checkPostStatus(
      accessToken,
      pendingData,
      integration
    );
  }

  override async finalizePost(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ) {
    return instagramProvider.finalizePost(accessToken, pendingData, integration);
  }

  async comment(
    id: string,
    postId: string,
    lastCommentId: string | undefined,
    accessToken: string,
    postDetails: PostDetails<InstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    return instagramProvider.comment(
      id,
      postId,
      lastCommentId,
      accessToken,
      postDetails,
      integration,
      'graph.instagram.com'
    );
  }

  async getComments(accessToken: string, internalId: string) {
    return instagramProvider.getComments(
      accessToken,
      internalId,
      'graph.instagram.com'
    );
  }

  async replyToComment(
    accessToken: string,
    commentId: string,
    message: string
  ) {
    return instagramProvider.replyToComment(
      accessToken,
      commentId,
      message,
      'graph.instagram.com'
    );
  }

  async analytics(id: string, accessToken: string, date: number) {
    return instagramProvider.analytics(
      id,
      accessToken,
      date,
      'graph.instagram.com'
    );
  }

  async postAnalytics(
    integrationId: string,
    accessToken: string,
    postId: string,
    date: number
  ) {
    return instagramProvider.postAnalytics(
      integrationId,
      accessToken,
      postId,
      date,
      'graph.instagram.com'
    );
  }
}
