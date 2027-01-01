import {
  containsVideo,
  POST0_CAPTION_LIMITS,
  requirePost0Platform,
} from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import { calendarMedia } from '../post0/shared-draft';
import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  Injectable,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { PostsRepository } from '@post0/nestjs-libraries/database/prisma/posts/posts.repository';
import { PostHogService } from '@post0/nestjs-libraries/posthog/posthog.service';
import { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';
import dayjs from 'dayjs';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import {
  Integration,
  Post,
  Media,
  From,
  CreationMethod,
  Prisma,
  State,
} from '@prisma/client';
import { GetPostsDto } from '@post0/nestjs-libraries/dtos/posts/get.posts.dto';
import { GetPostsListDto } from '@post0/nestjs-libraries/dtos/posts/get.posts.list.dto';
import { escapeRegExp, groupBy, shuffle, uniqBy } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import { CreateGeneratedPostsDto } from '@post0/nestjs-libraries/dtos/generator/create.generated.posts.dto';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { makeId } from '@post0/nestjs-libraries/services/make.is';
import utc from 'dayjs/plugin/utc';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { ShortLinkService } from '@post0/nestjs-libraries/short-linking/short.link.service';
import { CreateTagDto } from '@post0/nestjs-libraries/dtos/posts/create.tag.dto';
import {
  minifyPostsList,
  minifyPosts,
} from '@post0/helpers/utils/posts.list.minify';
import { getSsrfSafeAxios } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import sharp from 'sharp';
import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';
import { Readable } from 'stream';
import { resolve, sep } from 'path';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
dayjs.extend(utc);
import * as Sentry from '@sentry/nestjs';
import { TemporalService } from 'nestjs-temporal-core';
import { TypedSearchAttributes } from '@temporalio/common';
import {
  organizationId,
  postId as postIdSearchParam,
} from '@post0/nestjs-libraries/temporal/temporal.search.attribute';
import {
  AnalyticsData,
  PostPublication,
} from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { timer } from '@post0/helpers/utils/timer';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import { RefreshToken } from '@post0/nestjs-libraries/integrations/social.abstract';
import { RefreshIntegrationService } from '@post0/nestjs-libraries/integrations/refresh.integration.service';
import { hasExtension } from '@post0/helpers/utils/has.extension';
import { stripLinks } from '@post0/helpers/utils/strip.links';
import { projectPostFailure } from '@post0/nestjs-libraries/database/prisma/posts/post.failure-code';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { Post0BatchRepository } from '@post0/nestjs-libraries/database/prisma/post0/post0-batch.repository';
import { ForbiddenException, HttpException } from '@nestjs/common';
import { materializeThreadsClosingReply } from './threads-closing-reply';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import striptags from 'striptags';
import {
  EmailStatus,
  emailMilestone,
  emailWeeklyResult,
  emailParagraph,
  emailPostCard,
  siteUrl,
} from '@post0/nestjs-libraries/emails/email.templates';
import {
  postContentPlainText,
  sanitizePostContent,
} from '@post0/helpers/utils/sanitize.post.content';
import { CreatePublicCommentDto } from '@post0/nestjs-libraries/dtos/comments/add.comment.dto';
import { countLength } from '@post0/helpers/utils/count.length';

type PostWithConditionals = Post & {
  integration?: Integration;
  childrenPost: Post[];
};

// A short code for why a publish failed, never the platform's message: the
// workflow's own reasons, or the type of the activity failure. A deleted or
// already published post isn't a failed publish, so it gets no code.
const PUBLISH_ERROR_KINDS: Record<string, string | undefined> = {
  'No Post': undefined,
  'Already posted': undefined,
  'Refresh channel needed': 'refresh_needed',
  'Channel disabled': 'channel_disabled',
};
const publishErrorKind = (err: any): string | undefined => {
  if (typeof err === 'string') {
    return err in PUBLISH_ERROR_KINDS ? PUBLISH_ERROR_KINDS[err] : 'rejected';
  }
  if (err?.cause?.timeoutType !== undefined) {
    return 'timeout';
  }
  const type = String(err?.cause?.type || err?.type || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .slice(0, 40);
  return type || 'unknown';
};

@Injectable()
export class PostsService {
  private storage = UploadFactory.createStorage();
  constructor(
    private _postRepository: PostsRepository,
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService,
    private _mediaService: MediaService,
    private _shortLinkService: ShortLinkService,
    private _openaiService: OpenaiService,
    private _temporalService: TemporalService,
    private _refreshIntegrationService: RefreshIntegrationService,
    private _post0Access: Post0AccessService,
    private _post0Batches: Post0BatchRepository
  ) {}

  searchForMissingThreeHoursPosts() {
    return this._postRepository.searchForMissingThreeHoursPosts();
  }

  async updatePost(id: string, postId: string, releaseURL: string) {
    const post = await this._postRepository.updatePost(id, postId, releaseURL);
    this.capturePublishOutcome(id, 'post_published');
    return post;
  }

  // post_published / post_failed, counted on the workspace owner. The
  // comments of a thread are part of their post, so only the post counts.
  private capturePublishOutcome(
    id: string,
    event: 'post_published' | 'post_failed',
    properties: Record<string, unknown> = {}
  ) {
    if (!PostHogService.enabled()) {
      return;
    }
    this._postRepository
      .getPublishAnalytics(id)
      .then((post) => {
        if (!post || post.parentPostId) {
          return;
        }
        return PostHogService.capture(
          post.organization.users[0]?.userId,
          event,
          {
            ...properties,
            provider: post.integration.providerIdentifier,
            media_type: containsVideo(post.image)
              ? 'video'
              : post.image && post.image !== '[]'
              ? 'image'
              : 'text',
            source:
              post.creationMethod === 'POST0'
                ? 'ios'
                : post.creationMethod.toLowerCase(),
            organization_id: post.organizationId,
          }
        );
      })
      .catch((err) => {});
  }

  updateResolvedRelease(
    id: string,
    orgId: string,
    releaseId: string,
    releaseURL: string
  ) {
    return this._postRepository.updateResolvedRelease(
      id,
      orgId,
      releaseId,
      releaseURL
    );
  }

  async getMissingContent(
    orgId: string,
    postId: string,
    forceRefresh = false
  ): Promise<{ id: string; url: string }[]> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || post.releaseId !== 'missing') {
      return [];
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    if (!integrationProvider.missing) {
      return [];
    }

    const getIntegration = post.integration!;

    if (
      dayjs(getIntegration?.tokenExpiration).isBefore(dayjs()) ||
      forceRefresh
    ) {
      const data = await this._refreshIntegrationService.refresh(
        getIntegration
      );
      if (!data) {
        return [];
      }

      const { accessToken } = data;

      if (accessToken) {
        getIntegration.token = accessToken;

        if (integrationProvider.refreshWait) {
          await timer(10000);
        }
      } else {
        await this._integrationService.disconnectChannel(orgId, getIntegration);
        return [];
      }
    }

    try {
      return await integrationProvider.missing(
        getIntegration.internalId,
        getIntegration.token
      );
    } catch (e) {
      console.log(e);
      if (e instanceof RefreshToken) {
        return this.getMissingContent(orgId, postId, true);
      }
    }

    return [];
  }

  async getPostById(postId: string, orgId: string) {
    return this._postRepository.getPostById(postId, orgId);
  }

  async getPostTimeline(postId: string, orgId: string) {
    return this._postRepository.getPostTimeline(postId, orgId);
  }

  async updateReleaseId(orgId: string, postId: string, releaseId: string) {
    const post = await this._postRepository.getPostById(postId, orgId);

    // the URL is a bonus: connecting must not fail when it cannot be fetched
    let releaseURL: string | undefined;
    if (post?.releaseId === 'missing') {
      try {
        releaseURL = await this._integrationManager
          .getSocialIntegration(post.integration.providerIdentifier)
          .releaseUrl?.(
            post.integration.token,
            String(releaseId),
            post.integration
          );
      } catch (e) {
        console.log(e);
      }
    }

    return this._postRepository.updateReleaseId(
      postId,
      orgId,
      releaseId,
      releaseURL
    );
  }

  async resolveRelease(
    orgId: string,
    post: {
      id: string;
      releaseId: string;
      releaseURL: string;
      settings: string;
      integration: Integration;
    }
  ) {
    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    const resolved = await integrationProvider.resolveReleaseId?.(
      post.integration.token,
      post.releaseId,
      post.integration,
      JSON.parse(post.settings || '{}'),
      post.releaseURL
    );
    if (
      !resolved ||
      !('postId' in resolved) ||
      resolved.postId === post.releaseId
    ) {
      return {
        releaseId: post.releaseId,
        releaseURL: post.releaseURL,
        pending: !!resolved && 'pending' in resolved,
        unavailable: !!resolved && 'unavailable' in resolved,
      };
    }

    await this._postRepository.updateResolvedRelease(
      post.id,
      orgId,
      resolved.postId,
      resolved.releaseURL
    );
    return {
      releaseId: resolved.postId,
      releaseURL: resolved.releaseURL,
      pending: false,
      unavailable: false,
    };
  }

  // What an email shows of a post: its picture and the start of its text
  private emailPreview(post: { image: string | null; content: string }) {
    const media: Array<{ path?: string; thumbnail?: string }> = (() => {
      try {
        return JSON.parse(post.image || '[]');
      } catch (e) {
        return [];
      }
    })();
    const first = media[0];
    const thumbnail =
      first?.thumbnail ||
      (first?.path && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(first.path)
        ? first.path
        : undefined);

    const caption = striptags(
      (post.content || '').replace(/<\/(p|div|li)>|<br\s*\/?>/gi, ' ')
    )
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();

    return { media, thumbnail, caption };
  }

  // What an email about the views of a post shows of it
  private async emailResult(orgId: string, postId: string) {
    const post = await this._postRepository.getPostForNotification(
      postId,
      orgId
    );
    if (!post?.integration) {
      return null;
    }

    const { name, providerIdentifier } = post.integration;
    const { media, thumbnail, caption } = this.emailPreview(post);
    return {
      video: hasExtension(media[0]?.path, 'mp4'),
      // some names have a second line, "(Facebook Business)"
      platformName: (
        this._integrationManager.getSocialIntegration(providerIdentifier)
          ?.name || providerIdentifier
      ).split('\n')[0],
      platformIcon: `${siteUrl()}/icons/platforms/${providerIdentifier}.png`,
      channelName: name,
      caption,
      thumbnail,
      // multi-target posts join their links with commas
      postUrl: (post.releaseURL || '').split(',')[0],
    };
  }

  // The email for a post that passed a mark of views and is the best of its
  // channel, next to the usual views of that channel
  async milestoneEmail(
    orgId: string,
    postId: string,
    numbers: { mark: number; views: number; usual: number; bestOf?: number }
  ) {
    const post = await this.emailResult(orgId, postId);
    return post && emailMilestone({ ...numbers, ...post });
  }

  // The Monday email: what the posts of the last week got, and the best one
  async weeklyResultEmail(
    orgId: string,
    postId: string,
    numbers: { posts: number; total: number; views: number; usual?: number }
  ) {
    const post = await this.emailResult(orgId, postId);
    return post && emailWeeklyResult({ ...numbers, ...post });
  }

  // The email for a publish or failure notification: the post as a card, with
  // a button to the live post when the platform has given its link
  async notificationEmail(
    orgId: string,
    postId: string,
    status: EmailStatus,
    message: string
  ) {
    const post = await this._postRepository.getPostForNotification(
      postId,
      orgId
    );
    if (!post?.integration) {
      return { html: emailParagraph(message) };
    }

    const site = (process.env.FRONTEND_URL || 'https://post0.ai').replace(
      /\/$/,
      ''
    );
    const provider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );
    const platformName =
      provider?.name || post.integration.providerIdentifier;
    // the workflow's texts name the platform by its id ("tiktok"), outside of
    // links ("tiktok.com", "/tiktok")
    const rename = (text: string) =>
      text.replace(
        new RegExp(
          `(?<![./@\\w])${escapeRegExp(
            post.integration!.providerIdentifier
          )}(?![.\\w])`,
          'gi'
        ),
        platformName
      );

    // platforms that publish before they give the post link (TikTok during
    // moderation) store a placeholder: only link the post once it is resolved
    // (one read-only check, never a token refresh from an email)
    let postUrl = '';
    if (status === 'success' && post.releaseURL) {
      postUrl = post.releaseURL;
      if (provider?.resolveReleaseId) {
        try {
          const full = await this._postRepository.getPostById(postId, orgId);
          const release = await this.resolveRelease(orgId, full!);
          postUrl =
            release.pending || release.unavailable ? '' : release.releaseURL;
        } catch (e) {
          postUrl = '';
        }
      }
      // multi-target posts join their links with commas
      postUrl = (postUrl || '').split(',')[0];
    }

    const { thumbnail, caption } = this.emailPreview(post);

    const timeZone =
      post.organization?.users?.[0]?.user?.timezoneName || 'UTC';
    const formatTime = (zone: string) =>
      new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: zone,
        timeZoneName: 'short',
      }).format(post.publishDate);
    let time: string;
    try {
      time = formatTime(timeZone);
    } catch (e) {
      time = formatTime('UTC');
    }

    const card = emailPostCard({
      status,
      statusLabel:
        status === 'success'
          ? 'Published'
          : status === 'fail'
          ? 'Failed'
          : 'Needs attention',
      platformName,
      platformIcon: `${site}/icons/platforms/${post.integration.providerIdentifier}.png`,
      channelName: post.integration.name,
      time,
      caption,
      thumbnail,
      note:
        status === 'success'
          ? postUrl
            ? undefined
            : `${platformName} hasn't shared the link to this post yet. Open it from your Post0 calendar in a few minutes.`
          : rename(message),
      buttonLabel: postUrl
        ? `View on ${platformName}`
        : status === 'success'
        ? 'Open in Post0'
        : 'Fix in Post0',
      buttonUrl: postUrl || `${site}/launches`,
      ...(postUrl
        ? { secondaryLabel: 'Open in Post0', secondaryUrl: `${site}/launches` }
        : {}),
    });

    return {
      html: card,
      platform: { rename },
    };
  }

  async getReleaseURL(
    orgId: string,
    postId: string,
    forceRefresh = false
  ): Promise<{
    releaseURL: string;
    pending?: boolean;
    unavailable?: boolean;
    reconnect?: boolean;
  }> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || !post.releaseURL) {
      return { releaseURL: '' };
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    if (!integrationProvider.resolveReleaseId) {
      return { releaseURL: post.releaseURL };
    }

    const getIntegration = post.integration!;

    // only refreshed once the platform rejects the token, so a post that is
    // already resolved never reaches the platform
    if (forceRefresh) {
      const data = await this._refreshIntegrationService.refresh(
        getIntegration
      );
      if (!data) {
        return { releaseURL: post.releaseURL, reconnect: true };
      }

      const { accessToken } = data;

      if (accessToken) {
        getIntegration.token = accessToken;

        if (integrationProvider.refreshWait) {
          await timer(10000);
        }
      } else {
        await this._integrationService.disconnectChannel(orgId, getIntegration);
        return { releaseURL: post.releaseURL, reconnect: true };
      }
    }

    try {
      const { releaseURL, pending, unavailable } = await this.resolveRelease(
        orgId,
        post
      );
      return { releaseURL, pending, unavailable };
    } catch (e) {
      console.log(e);
      if (e instanceof RefreshToken && !forceRefresh) {
        return this.getReleaseURL(orgId, postId, true);
      }
    }

    return { releaseURL: post.releaseURL, pending: true };
  }

  async checkPostAnalytics(
    orgId: string,
    postId: string,
    date: number,
    forceRefresh = false
  ): Promise<AnalyticsData[] | { missing: true }> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || !post.releaseId) {
      return [];
    }

    if (post.releaseId === 'missing') {
      return { missing: true };
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    if (!integrationProvider.postAnalytics) {
      return [];
    }

    const getIntegration = post.integration!;

    if (
      dayjs(getIntegration?.tokenExpiration).isBefore(dayjs()) ||
      forceRefresh
    ) {
      const data = await this._refreshIntegrationService.refresh(
        getIntegration
      );
      if (!data) {
        return [];
      }

      const { accessToken } = data;

      if (accessToken) {
        getIntegration.token = accessToken;

        if (integrationProvider.refreshWait) {
          await timer(10000);
        }
      } else {
        await this._integrationService.disconnectChannel(orgId, getIntegration);
        return [];
      }
    }

    // const getIntegrationData = await ioRedis.get(
    //   `integration:${orgId}:${post.id}:${date}`
    // );
    // if (getIntegrationData) {
    //   return JSON.parse(getIntegrationData);
    // }

    try {
      const { releaseId } = await this.resolveRelease(orgId, post);

      const loadAnalytics = await integrationProvider.postAnalytics(
        getIntegration.internalId,
        getIntegration.token,
        releaseId,
        date
      );
      await ioRedis.set(
        `integration:${orgId}:${post.id}:${date}`,
        JSON.stringify(loadAnalytics),
        'EX',
        !process.env.NODE_ENV || process.env.NODE_ENV === 'development'
          ? 1
          : 3600
      );
      return loadAnalytics;
    } catch (e) {
      // Retry once with a refreshed token
      if (e instanceof RefreshToken && !forceRefresh) {
        return this.checkPostAnalytics(orgId, postId, date, true);
      }
      console.log(e);
    }

    return [];
  }

  getPublishedPosts(
    orgId: string,
    integration: string,
    from: Date,
    to: Date,
    take: number
  ) {
    return this._postRepository.getPublishedPosts(
      orgId,
      integration,
      from,
      to,
      take
    );
  }

  // The same video on every channel it was created with: this post and the
  // root posts of its batch siblings, each with its live analytics. Nothing
  // is stored (YouTube statistics must not be kept in the database).
  async checkBatchAnalytics(orgId: string, postId: string, date: number) {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || post.deletedAt) {
      return [];
    }

    const siblings = post.batchId
      ? await this._postRepository.getPostsByBatch(
          orgId,
          post.batchId,
          post.group
        )
      : [];
    const channels = uniqBy(
      [post, ...siblings.filter((sibling) => !sibling.parentPostId)],
      (item) => item.integrationId
    );

    return Promise.all(
      channels.map(async (item) => {
        const analytics = await this.checkPostAnalytics(orgId, item.id, date);
        return {
          postId: item.id,
          integrationId: item.integrationId,
          analytics: Array.isArray(analytics) ? analytics : [],
        };
      })
    );
  }

  async getStatistics(orgId: string, id: string) {
    const getPost = await this.getPostsRecursively(id, true, orgId, true);
    const content = getPost.map((p) => p.content);
    const shortLinksTracking = await this._shortLinkService.getStatistics(
      content
    );

    return {
      clicks: shortLinksTracking,
    };
  }

  async getPostPublication(
    orgId: string,
    postId: string
  ): Promise<PostPublication> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    if (post.state !== 'PUBLISHED') {
      return { kind: 'not_published' };
    }

    const provider = post.integration.providerIdentifier;
    const url = post.releaseURL;
    if (provider !== 'facebook') {
      return {
        kind: 'published',
        provider,
        url,
        readback: { kind: 'unsupported' },
      };
    }

    const isDifferentFacebookNode =
      url?.startsWith('https://www.facebook.com/reel/') ||
      url?.startsWith('https://www.facebook.com/stories/');
    if (isDifferentFacebookNode) {
      return {
        kind: 'published',
        provider,
        url,
        readback: { kind: 'unsupported' },
      };
    }

    const integrationProvider =
      this._integrationManager.getSocialIntegration(provider);
    if (!post.releaseId || !integrationProvider.readPublishedPost) {
      return {
        kind: 'published',
        provider,
        url,
        readback: { kind: 'unavailable' },
      };
    }

    try {
      const readback = await integrationProvider.readPublishedPost(
        post.integration.token,
        post.releaseId
      );
      return {
        kind: 'published',
        provider,
        url,
        readback: {
          kind: 'verified',
          post: readback,
          checkedAt: new Date().toISOString(),
        },
      };
    } catch {
      return {
        kind: 'published',
        provider,
        url,
        readback: { kind: 'unavailable' },
      };
    }
  }

  async mapTypeToPost(
    body: CreatePostDto,
    organization: string,
    replaceDraft: boolean = false
  ): Promise<CreatePostDto> {
    if (!body?.posts?.every((p) => p?.integration?.id)) {
      throw new BadRequestException('All posts must have an integration id');
    }

    const mappedValues = {
      ...body,
      type: replaceDraft ? 'schedule' : body?.type,
      posts: await Promise.all(
        body?.posts?.map(async (post) => {
          const integration = await this._integrationService.getIntegrationById(
            organization,
            post.integration.id
          );

          if (!integration) {
            throw new BadRequestException(
              `Integration with id ${post.integration.id} not found`
            );
          }

          return {
            type: replaceDraft ? 'schedule' : body?.type,
            ...post,
            settings: {
              ...(post.settings || ({} as any)),
              __type: integration.providerIdentifier,
            },
          };
        }) || []
      ),
    };

    const validationPipe = new ValidationPipe({
      skipMissingProperties: false,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    });

    return await validationPipe.transform(mappedValues, {
      type: 'body',
      metatype: CreatePostDto,
    });
  }

  async getPostsRecursively(
    id: string,
    includeIntegration = false,
    orgId?: string,
    isFirst?: boolean
  ): Promise<PostWithConditionals[]> {
    const post = await this._postRepository.getPost(
      id,
      includeIntegration,
      orgId,
      isFirst
    );

    if (!post) {
      return [];
    }

    return [
      post!,
      ...(post?.childrenPost?.length
        ? await this.getPostsRecursively(
            post?.childrenPost?.[0]?.id,
            false,
            orgId,
            false
          )
        : []),
    ];
  }

  async getPosts(orgId: string, query: GetPostsDto) {
    return this._postRepository.getPosts(orgId, query);
  }

  private async calendarRows<
    T extends Pick<
      Post,
      'id' | 'state' | 'image' | 'publishDate' | 'intervalInDays'
    >
  >(orgId: string, userId: string, posts: T[]) {
    const candidates = posts.filter(
      (post) =>
        post.state === 'QUEUE' &&
        !post.intervalInDays &&
        post.publishDate > new Date()
    );
    const editable = await this._postRepository.editableScheduleIds(
      orgId,
      userId,
      candidates.map((post) => post.id)
    );
    return posts.map(({ image, ...post }) => ({
      ...projectPostFailure(post),
      image,
      ...calendarMedia(image),
      canEditSchedule: editable.has(post.id),
    }));
  }

  async getPostsMinified(orgId: string, query: GetPostsDto, userId = '') {
    const posts = await this._postRepository.getPosts(orgId, query, true, true);
    return minifyPosts({
      posts: await this.calendarRows(orgId, userId, posts),
    });
  }

  async getPostsList(orgId: string, query: GetPostsListDto, userId: string) {
    const result = await this._postRepository.getPostsList(orgId, query);
    return minifyPostsList({
      ...result,
      posts: await this.calendarRows(orgId, userId, result.posts),
    });
  }

  async updateMedia(
    id: string,
    imagesList: any[],
    convertToJPEG = false,
    persist = true
  ) {
    try {
      let imageUpdateNeeded = false;
      const getImageList = await Promise.all(
        (
          await Promise.all(
            (imagesList || []).map(async (p: any) => {
              if (!p.id) {
                return p;
              }

              if (!p.path) {
                imageUpdateNeeded = true;
                return this._mediaService.getMediaById(p.id);
              }

              // the normalizer may have replaced the file after the post was
              // composed; a record still processing publishes the original
              const fresh = await this._mediaService.getMediaById(p.id);
              if (fresh?.status === 'ready' && fresh.path !== p.path) {
                imageUpdateNeeded = true;
                return { ...p, name: fresh.name, path: fresh.path };
              }

              return p;
            })
          )
        )
          .filter((m) => this.isAllowedMediaPath(m?.path))
          .map((m) => {
            return {
              ...m,
              url:
                m.path.indexOf('http') === -1
                  ? process.env.FRONTEND_URL +
                    '/' +
                    process.env.NEXT_PUBLIC_UPLOAD_STATIC_DIRECTORY +
                    m.path
                  : m.path,
              type: 'image',
              path:
                m.path.indexOf('http') === -1
                  ? process.env.UPLOAD_DIRECTORY + m.path
                  : m.path,
            };
          })
          .map(async (m) => {
            if (!convertToJPEG) {
              return m;
            }

            if (hasExtension(m.path, 'png')) {
              imageUpdateNeeded = true;
              // the media url is user-influenced, so it goes through the same
              // SSRF-safe client as the providers' media reads
              const response = await getSsrfSafeAxios().get(m.url, {
                responseType: 'arraybuffer',
              });

              const imageBuffer = Buffer.from(response.data);

              // Use sharp to get the metadata of the image
              const buffer = await sharp(imageBuffer)
                .jpeg({ quality: 100 })
                .toBuffer();

              const { path, originalname } = await this.storage.uploadFile({
                buffer,
                mimetype: 'image/jpeg',
                size: buffer.length,
                path: '',
                fieldname: '',
                destination: '',
                stream: new Readable(),
                filename: '',
                originalname: '',
                encoding: '',
              });

              return {
                ...m,
                name: originalname,
                url:
                  path.indexOf('http') === -1
                    ? process.env.FRONTEND_URL +
                      '/' +
                      process.env.NEXT_PUBLIC_UPLOAD_STATIC_DIRECTORY +
                      path
                    : path,
                type: 'image',
                path:
                  path.indexOf('http') === -1
                    ? process.env.UPLOAD_DIRECTORY + path
                    : path,
              };
            }

            return m;
          })
      );

      if (persist && imageUpdateNeeded) {
        await this._postRepository.updateImages(
          id,
          JSON.stringify(getImageList)
        );
      }

      return getImageList;
    } catch (err: any) {
      return (imagesList || []).filter((m) => this.isAllowedMediaPath(m?.path));
    }
  }

  // a media path that isn't a remote url is read straight from the worker's
  // disk, so it has to resolve inside UPLOAD_DIRECTORY
  private isAllowedMediaPath(path: unknown) {
    if (typeof path !== 'string' || /^https?:\/\//.test(path)) {
      return true;
    }

    // containing "http" anywhere skips the UPLOAD_DIRECTORY prefix, and the
    // providers would then read it relative to the working directory
    if (path.indexOf('http') > -1) {
      return false;
    }

    const base = resolve(String(process.env.UPLOAD_DIRECTORY));
    const filePath = resolve(process.env.UPLOAD_DIRECTORY + path);
    return filePath.startsWith(base + sep);
  }

  async getPostGroupDebugExport(orgId: string, group: string) {
    const loadAll = await this._postRepository.getPostsByGroup(orgId, group);
    const errors = await this._postRepository.getErrorsByPostIds(
      loadAll.map((p) => p.id)
    );
    const posts = this.arrangePostsByGroup(loadAll, undefined);
    const rootPost = posts[0] as any;

    return {
      type: 'draft' as const,
      shortLink: false,
      date: rootPost.publishDate.toISOString(),
      tags:
        rootPost.tags?.map((t: any) => ({
          value: t.tag.id,
          label: t.tag.name,
        })) || [],
      posts: [
        {
          integration: { id: 'REPLACE_WITH_LOCAL_INTEGRATION_ID' },
          group: rootPost.group,
          settings: JSON.parse(rootPost.settings || '{}'),
          value: posts.map((post) => ({
            content: post.content,
            image: JSON.parse(post.image || '[]'),
            delay: post.delay || 0,
          })),
        },
      ],
      _debug: {
        providerIdentifier: rootPost.integration?.providerIdentifier,
        providerName: rootPost.integration?.name,
        state: rootPost.state,
        error: rootPost.error,
        errors: errors.map((e) => ({
          message: e.message,
          platform: e.platform,
          body: e.body,
          createdAt: e.createdAt,
        })),
        originalGroup: group,
        originalPublishDate: rootPost.publishDate,
        exportedAt: new Date().toISOString(),
      },
    };
  }

  async getPostsByGroup(orgId: string, group: string) {
    const loadAll = await this._postRepository.getPostsByGroup(orgId, group);
    const posts = this.arrangePostsByGroup(loadAll, undefined);
    if (!posts.length) {
      throw new NotFoundException('Post not found');
    }

    const batch = posts[0].batchId
      ? await this._postRepository.getPostsByBatch(
          orgId,
          posts[0].batchId,
          group
        )
      : [];

    // the other channels the post was created with, the editor holds one
    // post per channel, and a channel that repeats differently is its own post
    const siblings = uniqBy(
      Object.values(groupBy(batch, (post) => post.group))
        .map((batchPosts) => this.arrangePostsByGroup(batchPosts, undefined))
        .filter(
          (batchPosts) =>
            batchPosts.length &&
            batchPosts[0].integrationId !== posts[0].integrationId &&
            batchPosts[0].intervalInDays === posts[0].intervalInDays
        ),
      (batchPosts) => batchPosts[0].integrationId
    );

    return {
      ...(await this.groupForEditor(posts)),
      siblings: await Promise.all(
        siblings.map((batchPosts) => this.groupForEditor(batchPosts))
      ),
    };
  }

  // the post as the editor loads it, its channel without the tokens
  private async groupForEditor(
    posts: PostWithConditionals[],
    convertToJPEG = false
  ) {
    return {
      group: posts?.[0]?.group,
      posts: await Promise.all(
        (posts || []).map(async ({ integration, ...post }) => ({
          ...post,
          ...(integration
            ? {
                integration: {
                  id: integration.id,
                  name: integration.name,
                  picture: integration.picture,
                  providerIdentifier: integration.providerIdentifier,
                  profile: integration.profile,
                },
              }
            : {}),
          image: await this.updateMedia(
            post.id,
            JSON.parse(post.image || '[]'),
            convertToJPEG,
            false
          ),
        }))
      ),
      integrationPicture: posts[0]?.integration?.picture,
      integration: posts[0].integrationId,
      settings: JSON.parse(posts[0].settings || '{}'),
    };
  }

  arrangePostsByGroup(all: any, parent?: string): PostWithConditionals[] {
    const findAll = all
      .filter((p: any) =>
        !parent ? !p.parentPostId : p.parentPostId === parent
      )
      .map(({ integration, ...all }: any) => ({
        ...all,
        ...(!parent ? { integration } : {}),
      }));

    return [
      ...findAll,
      ...(findAll.length
        ? findAll.flatMap((p: any) => this.arrangePostsByGroup(all, p.id))
        : []),
    ];
  }

  async getPost(orgId: string, id: string, convertToJPEG = false) {
    const posts = await this.getPostsRecursively(id, true, orgId, true);
    if (!posts?.[0]) {
      throw new NotFoundException('Post not found');
    }

    return this.groupForEditor(posts, convertToJPEG);
  }

  async getOldPosts(orgId: string, date: string) {
    return this._postRepository.getOldPosts(orgId, date);
  }

  public async updateTags(orgId: string, post: Post[]): Promise<Post[]> {
    const plainText = JSON.stringify(post);
    const extract = Array.from(
      plainText.match(/\(post:[a-zA-Z0-9-_]+\)/g) || []
    );
    if (!extract.length) {
      return post;
    }

    const ids = (extract || []).map((e) =>
      e.replace('(post:', '').replace(')', '')
    );
    const urls = await this._postRepository.getPostUrls(orgId, ids);
    const replaceTags = (text: string, escape = (url: string) => url) =>
      ids.reduce((acc, value) => {
        const findUrl = urls?.find?.((u) => u.id === value)?.releaseURL || '';
        return acc.replace(new RegExp(`\\(post:${value}\\)`, 'g'), () =>
          escape(findUrl.split(',')[0])
        );
      }, text);

    // the release url is whatever the platform answered, so it only goes where
    // a tag is written, the content and the settings (escaped for their json),
    // and never into the media list, which was validated before this runs
    return post.map((p) => ({
      ...p,
      content: p.content && replaceTags(p.content),
      settings:
        p.settings &&
        replaceTags(p.settings, (url) => JSON.stringify(url).slice(1, -1)),
    }));
  }

  public async checkInternalPlug(
    integration: Integration,
    orgId: string,
    id: string,
    settings: any
  ) {
    const plugs = Object.entries(settings).filter(([key]) => {
      return key.indexOf('plug-') > -1;
    });

    if (plugs.length === 0) {
      return [];
    }

    const parsePlugs = plugs.reduce((all, [key, value]) => {
      const [_, name, identifier] = key.split('--');
      all[name] = all[name] || { name };
      all[name][identifier] = value;
      return all;
    }, {} as any);

    const list: {
      name: string;
      integrations: { id: string }[];
      delay: string;
      active: boolean;
    }[] = Object.values(parsePlugs);

    return (list || []).flatMap((trigger) => {
      return (trigger?.integrations || []).flatMap((int) => ({
        type: 'internal-plug',
        post: id,
        originalIntegration: integration.id,
        integration: int.id,
        plugName: trigger.name,
        orgId: orgId,
        delay: +trigger.delay,
        information: trigger,
      }));
    });
  }

  public async checkPlugs(
    orgId: string,
    providerName: string,
    integrationId: string
  ) {
    const loadAllPlugs = this._integrationManager.getAllPlugs();
    const getPlugs = await this._integrationService.getPlugs(
      orgId,
      integrationId
    );

    const currentPlug = loadAllPlugs.find((p) => p.identifier === providerName);

    return getPlugs
      .filter((plug) => {
        return currentPlug?.plugs?.some(
          (p: any) => p.methodName === plug.plugFunction
        );
      })
      .map((plug) => {
        const runPlug = currentPlug?.plugs?.find(
          (p: any) => p.methodName === plug.plugFunction
        )!;
        return {
          type: 'global',
          plugId: plug.id,
          delay: runPlug.runEveryMilliseconds,
          totalRuns: runPlug.totalRuns,
        };
      });
  }

  async getScheduledPost(orgId: string, userId: string, id: string) {
    const post = await this._postRepository.getScheduledPost(orgId, userId, id);
    if (!post) throw new NotFoundException('This post is no longer scheduled.');
    return {
      id,
      integrationId: post.integrationId,
      content: post.content,
      publishTime: post.publishDate.getTime(),
      version: post.updatedAt.toISOString(),
    };
  }

  async stopScheduledWorkflow(id: string) {
    // The workflow also re-reads the undeleted destination before dispatch.
    try {
      const handle = await this._temporalService.client.getWorkflowHandle(
        `post_${id}`
      );
      await handle?.terminate();
    } catch (error) {
      Sentry.captureException(error);
    }
  }

  async changeScheduledPost(
    orgId: string,
    userId: string,
    id: string,
    body: unknown
  ) {
    if (
      !body ||
      typeof body !== 'object' ||
      !('version' in body) ||
      !('action' in body)
    ) {
      throw new BadRequestException(
        'A schedule action and version are required.'
      );
    }
    const post = await this._postRepository.getScheduledPost(orgId, userId, id);
    if (!post || body.version !== post.updatedAt.toISOString()) {
      throw new ConflictException('Reload the post before editing.');
    }

    if (body.action === 'cancel') {
      const result = await this._postRepository.updateScheduledPost(
        orgId,
        userId,
        id,
        post.updatedAt,
        { deletedAt: new Date() }
      );
      if (!result.count) throw new ConflictException('The post changed.');
      await this.stopScheduledWorkflow(id);
      return { id, action: 'cancel' };
    }

    if (
      body.action !== 'save' ||
      !('content' in body) ||
      typeof body.content !== 'string' ||
      !('publishTime' in body) ||
      typeof body.publishTime !== 'number' ||
      !Number.isSafeInteger(body.publishTime) ||
      body.publishTime > 8.64e15
    ) {
      throw new BadRequestException(
        'A caption and scheduled time are required.'
      );
    }
    const provider = post.integration.providerIdentifier;
    const maximum = POST0_CAPTION_LIMITS[requirePost0Platform(provider)];
    const content =
      body.content === post.content
        ? post.content
        : sanitizePostContent(body.content);
    const caption = stripHtmlValidation('normal', content, true);
    if (!caption.trim() || countLength(provider, caption) > maximum) {
      throw new BadRequestException('Invalid caption length.');
    }
    if (body.publishTime <= Date.now() + 60_000) {
      throw new BadRequestException(
        'Choose a time more than one minute ahead.'
      );
    }
    const publishDate = new Date(body.publishTime);
    const dates =
      containsVideo(post.image) &&
      body.publishTime !== post.publishDate.getTime()
        ? [publishDate]
        : [];
    const updatedAt = new Date(
      Math.max(Date.now(), post.updatedAt.getTime() + 1)
    );
    const result = await this.saveWithQuota(
      orgId,
      dates,
      this.ownBatchIds(post),
      (tx) =>
        this._postRepository.updateScheduledPost(
          orgId,
          userId,
          id,
          post.updatedAt,
          { content, publishDate, updatedAt },
          60_000,
          tx
        )
    );
    if (!result.count) throw new ConflictException('The post changed.');
    if (body.publishTime !== post.publishDate.getTime()) {
      try {
        await this.replacePostWorkflow(
          provider,
          id,
          orgId,
          this.workflowFor(post.creationMethod)
        );
      } catch (error) {
        await this._postRepository.updateScheduledPost(
          orgId,
          userId,
          id,
          updatedAt,
          {
            content: post.content,
            publishDate: post.publishDate,
          }
        );
        throw new ServiceUnavailableException(
          'Reload the schedule and try again.'
        );
      }
    }
    return { id, action: 'save' };
  }

  async deletePost(orgId: string, group: string, iphonePostId?: string) {
    const post = await this._postRepository.deletePost(orgId, group, iphonePostId);

    if (post?.id) {
      try {
        const workflows = this._temporalService.client
          .getRawClient()
          ?.workflow.list({
            query: `postId="${post.id}" AND ExecutionStatus="Running"`,
          });

        for await (const executionInfo of workflows) {
          try {
            const workflow =
              await this._temporalService.client.getWorkflowHandle(
                executionInfo.workflowId
              );
            if (
              workflow &&
              (await workflow.describe()).status.name !== 'TERMINATED'
            ) {
              await workflow.terminate();
            }
          } catch (err) {}
        }
      } catch (err) {}

      return { id: post.id };
    }

    return { error: true };
  }

  async countPostsFromDay(orgId: string, date: Date) {
    return this._postRepository.countPostsFromDay(orgId, date);
  }

  getPostByForWebhookId(id: string, integrationId: string) {
    return this._postRepository.getPostByForWebhookId(id, integrationId);
  }

  // Use the existing guarded workflow for every Post0 publishing surface,
  // including web/API retries and recovered schedules. Keep upstream behavior
  // when Post0 is disabled and for automated posts outside the quota.
  workflowFor(method: CreationMethod) {
    return method === 'POST0' ||
      (method !== 'AUTOPOST' && this._post0Access.enabled())
      ? 'post0WorkflowV113'
      : 'postWorkflowV112';
  }

  async startWorkflow(
    taskQueue: string,
    postId: string,
    orgId: string,
    state: State,
    workflowName?: string
  ) {
    try {
      const workflows = this._temporalService.client
        .getRawClient()
        ?.workflow.list({
          query: `postId="${postId}" AND ExecutionStatus="Running"`,
        });

      for await (const executionInfo of workflows) {
        try {
          const workflow = await this._temporalService.client.getWorkflowHandle(
            executionInfo.workflowId
          );
          if (
            workflow &&
            (await workflow.describe()).status.name !== 'TERMINATED'
          ) {
            await workflow.terminate();
          }
        } catch (err) {}
      }
    } catch (err) {}

    if (state === 'DRAFT') {
      return;
    }

    try {
      await this.replacePostWorkflow(
        taskQueue, postId, orgId, workflowName ?? this.workflowFor('UNKNOWN')
      );
    } catch (err) {}
  }

  private async replacePostWorkflow(
    taskQueue: string,
    postId: string,
    orgId: string,
    workflowName: string
  ) {
    const client = this._temporalService.client.getRawClient();
    if (!client)
      throw new ServiceUnavailableException('Scheduling unavailable.');
    await client.workflow.start(workflowName, {
      workflowId: `post_${postId}`,
      taskQueue: 'main',
      workflowIdConflictPolicy: 'TERMINATE_EXISTING',
      args: [
        {
          taskQueue: taskQueue,
          postId: postId,
          organizationId: orgId,
        },
      ],
      typedSearchAttributes: new TypedSearchAttributes([
        {
          key: postIdSearchParam,
          value: postId,
        },
        {
          key: organizationId,
          value: orgId,
        },
      ]),
    });
  }

  /**
   * Server-side validation that used to live on the client (`checkValidity` +
   * the manage modal loop). Runs the provider's settings DTO validation, the
   * provider `checkValidity` (media rules) and the empty-content / too-long
   * character checks. Returns one result per post so the frontend can show the
   * same toasts it did before — and so `/posts` can refuse to create invalid
   * posts.
   */
  async validatePosts(
    orgId: string,
    posts: Array<{
      integration: { id: string };
      value: Array<{
        content?: string;
        image?: Array<{ path: string; thumbnail?: string }>;
      }>;
      settings?: any;
    }>
  ) {
    return Promise.all(
      (posts || []).map(async (post) => {
        const integration = await this._integrationService.getIntegrationById(
          orgId,
          post?.integration?.id
        );

        if (!integration) {
          throw new BadRequestException(
            `Integration with id ${post?.integration?.id} not found`
          );
        }

        const provider = this._integrationManager.getSocialIntegration(
          integration.providerIdentifier
        );

        let additionalSettings: any[] = [];
        try {
          additionalSettings = JSON.parse(
            integration.additionalSettings || '[]'
          );
        } catch {
          additionalSettings = [];
        }

        const settings = post.settings || {};
        const media = (post.value || []).map((p) => p.image || []);

        // Settings DTO validation — mirrors the client `form.trigger()`.
        let valid = true;
        let settingsError = '';
        if (provider?.dto) {
          const instance = plainToInstance(provider.dto, settings, {
            enableImplicitConversion: false,
          });
          const validationErrors = await validate(instance as object, {
            skipMissingProperties: false,
          });
          settingsError = this.firstValidationError(validationErrors);
          valid = validationErrors.length === 0;
        }

        // Provider-specific media validation (the old client `checkValidity`).
        let errors: string | true = true;
        try {
          errors = await provider.checkValidity(
            media,
            settings,
            additionalSettings
          );
        } catch (err: any) {
          errors = err?.message || 'Invalid media';
        }

        const maximumCharacters = provider.maxLength(
          additionalSettings,
          settings
        );

        const emptyContent = (post.value || []).some((a) => {
          const strip = stripHtmlValidation('normal', a.content || '', true);
          const length = countLength(integration.providerIdentifier, strip);
          return length === 0 && (a.image || []).length === 0;
        });

        const tooLong = (post.value || []).some((a) => {
          const strip = stripHtmlValidation('normal', a.content || '', true);
          const counted = countLength(integration.providerIdentifier, strip);
          return counted > (maximumCharacters || 1000000);
        });

        return {
          id: integration.id,
          identifier: integration.providerIdentifier,
          name: integration.name,
          valid,
          settingsError,
          errors,
          emptyContent,
          tooLong,
          maximumCharacters,
        };
      })
    );
  }

  /** Returns the first class-validator message (incl. nested children), or ''. */
  private firstValidationError(errors: any[]): string {
    for (const e of errors || []) {
      if (e?.constraints) {
        return Object.values(e.constraints as Record<string, string>)[0] || '';
      }
      const child = e?.children?.length
        ? this.firstValidationError(e.children)
        : '';
      if (child) {
        return child;
      }
    }
    return '';
  }

  // A schedule-type save targeting an already-PUBLISHED post republishes it to
  // the platform: require the explicit `republish` opt-in instead. The message
  // doubles as the confirmation dialog for API/MCP automation.
  private guardAgainstRepublish(
    post: {
      state: State;
      publishDate: Date;
      integration?: { providerIdentifier: string };
    } | null,
    source: 'createPost' | 'changeDate'
  ) {
    if (post?.state !== 'PUBLISHED') {
      return;
    }

    const howToUpdate =
      source === 'createPost' ? `use type 'update'` : `use action 'update'`;

    throw new BadRequestException(
      `This post was already published on ${dayjs
        .utc(post.publishDate)
        .format(
          'YYYY-MM-DD HH:mm'
        )} UTC. Saving it this way would publish it again to ${
        post.integration?.providerIdentifier || 'the channel'
      }. To edit without republishing, ${howToUpdate}. To intentionally publish again, pass republish: true.`
    );
  }

  async createPost(
    orgId: string,
    body: CreatePostDto,
    creationMethod: CreationMethod,
    keepGroup = false,
    userId?: string
  ): Promise<any[]> {
    for (const value of body.posts.flatMap((post) => post.value)) {
      if (
        value.id &&
        (await this._post0Batches.getPostContext(value.id))?.creationMethod ===
          'POST0'
      ) {
        throw new ForbiddenException(
          'Use the Post0 batch workflow to edit this post.'
        );
      }
    }
    const now = new Date();
    const dates =
      creationMethod !== 'AUTOPOST' &&
      creationMethod !== 'POST0' &&
      body.type !== 'draft' &&
      this._post0Access.enabled()
        ? body.posts
            .filter((post) =>
              post.value.some((item) => containsVideo(item.image))
            )
            .map((post) =>
              body.type === 'now' ? now : dayjs(post.date || body.date).toDate()
            )
        : [];
    const exclude = dates.length
      ? await this._postRepository.getBatchIds(
          orgId,
          body.posts
            .flatMap((post) => post.value.map((p) => p.id))
            .filter(Boolean),
          body.posts.map((post) => post.group).filter(Boolean)
        )
      : [];
    const prepared: CreatePostDto['posts'] = [];
    const postList = [];
    const batchId = uuidv4();
    for (const incomingPost of body.posts) {
      const post = materializeThreadsClosingReply(incomingPost);
      if (
        (body.type === 'schedule' || body.type === 'now') &&
        !body.republish &&
        post.value?.[0]?.id
      ) {
        this.guardAgainstRepublish(
          await this._postRepository.getPostById(post.value[0].id, orgId),
          'createPost'
        );
      }
      const provider = this._integrationManager.getSocialIntegration(
        (post.settings as any)?.__type
      );
      const removeLinks = !!provider?.stripLinks?.();

      const messages = (post.value || []).map((p) => p.content);
      // No point shortlinking links on platforms that strip them out anyway
      const updateContent =
        !body.shortLink || removeLinks
          ? messages
          : await this._shortLinkService.convertTextToShortLinks(
              orgId,
              messages
            );

      post.value = (post.value || []).map((p, i) => ({
        ...p,
        content: removeLinks ? stripLinks(updateContent[i]) : updateContent[i],
      }));

      prepared.push(post);
    }

    // Commit the entire edit before starting any workflows, including a version
    // check per destination so a stale second row cannot overwrite a newer draft.
    const saved = await this.saveWithQuota(
      orgId,
      dates,
      exclude,
      async (tx) => {
        const result = [];
        for (const post of prepared) {
          const { posts } = await this._postRepository.createOrUpdatePost(
            body.type,
            orgId,
            body.type === 'now'
              ? dayjs(now).format('YYYY-MM-DDTHH:mm:00')
              : post.date || body.date,
            post,
            body.tags,
            creationMethod,
            body.inter,
            keepGroup,
            batchId,
            tx
          );
          result.push({ posts, post });
        }
        return result;
      }
    );

    for (const { post, posts } of saved) {
      if (!posts?.length) {
        return [] as any[];
      }

      const existingIds = (post.value || []).map((p) => p.id).filter(Boolean);
      await this.detachStaleAnchors(
        posts.filter((p) => existingIds.includes(p.id))
      );

      if (body.type !== 'update') {
        this.startWorkflow(
          post.settings.__type,
          posts[0].id,
          orgId,
          posts[0].state,
          body.type === 'draft' ? undefined : this.workflowFor(creationMethod)
        ).catch((err) => {});
      }

      Sentry.metrics.count('post_created', 1);
      postList.push({
        postId: posts[0].id,
        integration: post.integration.id,
      });
    }

    return postList;
  }

  // Update ONLY the provider settings of a not-yet-published post (scheduled or
  // draft). The passed keys are merged into the existing settings; content and
  // publish date stay as they are, so the running publish workflow is left
  // untouched (type "update"). Shared by the agent/MCP tool and the public API
  // PUT /posts/:id/settings so both go through one path.
  async updatePostSettings(
    orgId: string,
    postId: string,
    settings: Record<string, any>,
    creationMethod: CreationMethod
  ): Promise<{ postId: string; publishDate: string }> {
    return this.updatePostInPlace(orgId, postId, { settings }, creationMethod);
  }

  // Replace the text of a not-yet-published post (scheduled or draft), keeping
  // its media, comments, settings and publish date, like updatePostSettings
  async updatePostContent(
    orgId: string,
    postId: string,
    content: string,
    creationMethod: CreationMethod
  ): Promise<{ postId: string; publishDate: string }> {
    return this.updatePostInPlace(orgId, postId, { content }, creationMethod);
  }

  private async updatePostInPlace(
    orgId: string,
    postId: string,
    changes: { settings?: Record<string, any>; content?: string },
    creationMethod: CreationMethod
  ): Promise<{ postId: string; publishDate: string }> {
    const { settings } = changes;
    // Ordered as post -> comments, root includes integration and tags.
    const ordered = await this.getPostsRecursively(postId, true, orgId, true);

    const [root] = ordered;
    if (!root) {
      throw new NotFoundException('Post not found');
    }

    if (root.parentPostId) {
      throw new BadRequestException(
        'This id belongs to a comment, pass the id of the main post'
      );
    }

    if (root.state !== 'QUEUE' && root.state !== 'DRAFT') {
      throw new BadRequestException(
        'Only scheduled posts that were not published yet (or drafts) can be updated'
      );
    }

    if (
      root.state === 'QUEUE' &&
      dayjs.utc(root.publishDate).isBefore(dayjs.utc())
    ) {
      throw new BadRequestException(
        'The publish time of this post already passed, it cannot be updated'
      );
    }

    const integration = (root as any).integration;

    let existingSettings: Record<string, any>;
    try {
      existingSettings = JSON.parse(root.settings || '{}');
    } catch (err) {
      existingSettings = {};
    }

    // Merge: only the passed keys change, everything else stays.
    const mergedSettings = {
      ...existingSettings,
      ...(settings || {}),
      __type: integration.providerIdentifier,
    };

    // Keep the existing content/ids so the posts are updated in place (the
    // workflow identity is preserved) - only the settings or the main post's
    // text differ.
    const value = ordered.map((p) => {
      let image = [];
      try {
        image = JSON.parse(p.image || '[]');
      } catch (err) {}
      return {
        id: p.id,
        content:
          p.id === root.id && changes.content !== undefined
            ? changes.content
            : p.content,
        delay: p.delay || 0,
        image,
      };
    });

    // Same server-side validation as the dashboard / public create route.
    const [validation] = await this.validatePosts(orgId, [
      {
        integration: { id: integration.id },
        settings: mergedSettings,
        value: value.map((p) => ({ content: p.content, image: p.image })),
      },
    ]);

    if (validation.emptyContent) {
      throw new BadRequestException(
        `${validation.name}: Your post should have at least one character or one image.`
      );
    }

    if (root.state !== 'DRAFT') {
      if (!validation.valid) {
        throw new BadRequestException(
          `${validation.name}: ${
            validation.settingsError || 'Please fix your settings'
          }`
        );
      }

      if (validation.errors !== true) {
        throw new BadRequestException(
          `${validation.name}: ${validation.errors}`
        );
      }

      if (validation.tooLong) {
        throw new BadRequestException(
          `${validation.name}: The maximum characters is ${validation.maximumCharacters}`
        );
      }
    }

    const date = dayjs.utc(root.publishDate).format('YYYY-MM-DDTHH:mm:ss');

    const [output] = await this.createPost(
      orgId,
      {
        date,
        // Settings-only update: keep the current state and leave the running
        // publish workflow alone.
        type: 'update',
        shortLink: false,
        tags: ((root as any).tags || []).map((t: any) => ({
          value: t.tag.name,
          label: t.tag.name,
        })),
        posts: [
          {
            integration,
            group: root.group,
            settings: mergedSettings,
            value,
          },
        ],
      } as any,
      creationMethod,
      // Keep the group stable: a client may have the calendar open while the
      // settings are updated out of band, and the calendar links posts by group.
      true
    );

    if (!output) {
      throw new BadRequestException('Failed to update the post');
    }

    return {
      postId: output.postId,
      publishDate: date,
    };
  }

  async separatePosts(content: string, len: number) {
    return this._openaiService.separatePosts(content, len);
  }

  async changeState(id: string, state: State, err?: any, body?: any) {
    const update = await this._postRepository.changeState(
      id,
      state,
      err,
      body
    );
    const errorKind = state === 'ERROR' ? publishErrorKind(err) : undefined;
    if (errorKind) {
      this.capturePublishOutcome(id, 'post_failed', { error_kind: errorKind });
    }
    return update;
  }

  async changePostStatus(
    orgId: string,
    id: string,
    status: 'draft' | 'schedule',
    userId?: string
  ) {
    const getPostById = await this._postRepository.getPostById(id, orgId);
    if (!getPostById) {
      throw new BadRequestException('Post not found');
    }
    const dates =
      status === 'schedule' &&
      getPostById.creationMethod !== 'AUTOPOST' &&
      containsVideo(getPostById.image)
        ? [getPostById.publishDate]
        : [];
    const state: State = status === 'draft' ? 'DRAFT' : 'QUEUE';
    await this.saveWithQuota(
      orgId,
      dates,
      this.ownBatchIds(getPostById),
      (tx) =>
        this._postRepository.changeState(id, state, undefined, undefined, tx)
    );

    try {
      await this.startWorkflow(
        getPostById.integration.providerIdentifier,
        getPostById.id,
        orgId,
        state,
        this.workflowFor(getPostById.creationMethod)
      );
    } catch (err) {}

    return { id, state };
  }

  async changeDate(
    orgId: string,
    id: string,
    date: string,
    action: 'schedule' | 'update' = 'schedule',
    republish = false,
    userId?: string
  ) {
    const getPostById = await this._postRepository.getPostById(id, orgId);
    if (!getPostById) throw new BadRequestException('Post not found');
    const dates =
      getPostById.state !== 'DRAFT' &&
      containsVideo(getPostById.image) &&
      getPostById.creationMethod !== 'AUTOPOST'
        ? [dayjs(date).toDate()]
        : [];

    if (action === 'schedule' && !republish) {
      this.guardAgainstRepublish(getPostById, 'changeDate');
    }

    // schedule: Set status to QUEUE and change date (reschedule the post)
    // update: Just change the date without changing the status
    const newDate = await this.saveWithQuota(
      orgId,
      dates,
      this.ownBatchIds(getPostById),
      (tx) =>
        this._postRepository.changeDate(
          orgId,
          id,
          date,
          getPostById.state === 'DRAFT',
          action,
          tx
        )
    );

    if (action === 'schedule') {
      try {
        await this.startWorkflow(
          getPostById.integration.providerIdentifier,
          getPostById.id,
          orgId,
          getPostById.state === 'DRAFT' ? 'DRAFT' : 'QUEUE',
          this.workflowFor(getPostById.creationMethod)
        );
      } catch (err) {}
    }

    return newDate;
  }

  private async saveWithQuota<T>(
    orgId: string,
    dates: Date[],
    excludeBatchIds: string[],
    write: (tx: Prisma.TransactionClient) => Promise<T>
  ) {
    const months = uniqBy(dates, (date) => dayjs.utc(date).format('YYYY-MM'));
    if (!months.length || !this._post0Access.enabled()) {
      return this._postRepository.saveTogether(write);
    }
    // Keep network calls outside the serializable transaction.
    if (
      !(await this._post0Access.withinFreeQuota(orgId, months, excludeBatchIds))
    ) {
      if (!(await this._post0Access.hasActivePro(orgId))) {
        throw new HttpException('Post0 Pro is required.', 402);
      }
      return this._postRepository.saveTogether(write);
    }
    const limit = await this._post0Access.freeVideosFor(orgId);
    return this._postRepository.saveTogether(async (tx) => {
      const saved = await write(tx);
      for (const month of months) {
        const used = await this._post0Batches.countVideos(orgId, month, [], tx);
        if (used > limit) {
          throw new ConflictException(
            'Monthly video usage changed. Refresh and try again.'
          );
        }
      }
      return saved;
    });
  }

  private ownBatchIds(post: {
    batchId: string | null;
    post0BatchId: string | null;
  }) {
    return [post.batchId, post.post0BatchId].filter(Boolean) as string[];
  }

  async generatePostsDraft(orgId: string, body: CreateGeneratedPostsDto) {
    const getAllIntegrations = (
      await this._integrationService.getIntegrationsList(orgId)
    ).filter((f) => !f.disabled && f.providerIdentifier !== 'reddit');

    // const posts = chunk(body.posts, getAllIntegrations.length);
    const allDates = dayjs()
      .isoWeek(body.week)
      .year(body.year)
      .startOf('isoWeek');

    const dates = [...new Array(7)].map((_, i) => {
      return allDates.add(i, 'day').format('YYYY-MM-DD');
    });

    const findTime = (): string => {
      const totalMinutes = Math.floor(Math.random() * 144) * 10;

      // Convert total minutes to hours and minutes
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      // Format hours and minutes to always be two digits
      const formattedHours = hours.toString().padStart(2, '0');
      const formattedMinutes = minutes.toString().padStart(2, '0');
      const randomDate =
        shuffle(dates)[0] + 'T' + `${formattedHours}:${formattedMinutes}:00`;

      if (dayjs(randomDate).isBefore(dayjs())) {
        return findTime();
      }

      return randomDate;
    };

    for (const integration of getAllIntegrations) {
      for (const toPost of body.posts) {
        const group = makeId(10);
        const randomDate = findTime();

        await this.createPost(
          orgId,
          {
            type: 'draft',
            date: randomDate,
            order: '',
            shortLink: false,
            tags: [],
            posts: [
              {
                group,
                integration: {
                  id: integration.id,
                },
                settings: {
                  __type: integration.providerIdentifier as any,
                  title: '',
                  tags: [],
                  subreddit: [],
                },
                value: [
                  ...toPost.list.map((l) => ({
                    id: '',
                    content: l.post,
                    delay: 0,
                    image: [],
                  })),
                  {
                    id: '',
                    delay: 0,
                    content: `Check out the full story here:\n${
                      body.postId || body.url
                    }`,
                    image: [],
                  },
                ],
              },
            ],
          },
          'WEB'
        );
      }
    }
  }

  findAllExistingCategories() {
    return this._postRepository.findAllExistingCategories();
  }

  findAllExistingTopicsOfCategory(category: string) {
    return this._postRepository.findAllExistingTopicsOfCategory(category);
  }

  findPopularPosts(category: string, topic?: string) {
    return this._postRepository.findPopularPosts(category, topic);
  }

  async findFreeDateTime(orgId: string, integrationId?: string) {
    const findTimes = await this._integrationService.findFreeDateTime(
      orgId,
      integrationId
    );
    return this.findFreeDateTimeRecursive(
      orgId,
      findTimes.length ? findTimes : [120, 400, 700],
      dayjs.utc().startOf('day'),
      0
    );
  }

  async createPopularPosts(post: {
    category: string;
    topic: string;
    content: string;
    hook: string;
  }) {
    return this._postRepository.createPopularPosts(post);
  }

  private async findFreeDateTimeRecursive(
    orgId: string,
    times: number[],
    date: dayjs.Dayjs,
    daysChecked: number
  ): Promise<string> {
    // stop searching after a year so an empty times list can never recurse forever
    if (daysChecked > 365) {
      return date
        .clone()
        .add(times[0] || 0, 'minutes')
        .format('YYYY-MM-DDTHH:mm:00');
    }

    const list = await this._postRepository.getPostsCountsByDates(
      orgId,
      times,
      date
    );

    if (!list.length) {
      return this.findFreeDateTimeRecursive(
        orgId,
        times,
        date.add(1, 'day'),
        daysChecked + 1
      );
    }

    const num = list.reduce<null | number>((prev, curr) => {
      if (prev === null || prev > curr) {
        return curr;
      }
      return prev;
    }, null) as number;

    return date.clone().add(num, 'minutes').format('YYYY-MM-DDTHH:mm:00');
  }

  async getComments(previewId: string) {
    const posts = await this.getPostsRecursively(previewId, false);
    const comments = await this._postRepository.getCommentsForPosts(
      posts.map((p) => p.id)
    );

    return comments.map((comment) => ({
      id: comment.id,
      postId: comment.postId,
      parentId: comment.parentId,
      content: comment.content,
      anchorStart: comment.anchorStart,
      anchorEnd: comment.anchorEnd,
      anchorQuote: comment.anchorQuote,
      resolvedAt: comment.resolvedAt,
      createdAt: comment.createdAt,
      name: comment.userId
        ? [comment.user?.name, comment.user?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim() || null
        : comment.displayName,
    }));
  }

  async createPublicComment(
    previewId: string,
    body: CreatePublicCommentDto,
    userId: string | null,
    ip: string
  ) {
    const posts = await this.getPostsRecursively(previewId, false);
    if (!posts.length) {
      throw new NotFoundException('Post not found');
    }

    let post = body.postId ? posts.find((p) => p.id === body.postId) : posts[0];
    if (!post) {
      throw new BadRequestException('Post does not belong to this preview');
    }

    if (!userId) {
      if (!body.displayName?.trim()) {
        throw new BadRequestException('Name is required');
      }
      await this.verifyRecaptcha(body.recaptchaToken, ip);
    }

    const hasStart = typeof body.anchorStart === 'number';
    const hasEnd = typeof body.anchorEnd === 'number';
    if (hasStart !== hasEnd) {
      throw new BadRequestException('Both anchor offsets are required');
    }

    if (body.parentId) {
      const parent = await this._postRepository.getCommentById(body.parentId);
      if (!parent || !posts.some((p) => p.id === parent.postId)) {
        throw new BadRequestException('Parent comment not found');
      }
      if (parent.parentId) {
        throw new BadRequestException(
          'Replies can only be added to a root comment'
        );
      }
      if (hasStart || body.anchorQuote) {
        throw new BadRequestException('Replies cannot be anchored');
      }
      post = posts.find((p) => p.id === parent.postId)!;
    }

    if (hasStart) {
      const plainText = postContentPlainText(post.content);
      if (
        body.anchorStart! < 0 ||
        body.anchorStart! >= body.anchorEnd! ||
        body.anchorEnd! > plainText.length
      ) {
        throw new BadRequestException('Anchor is out of range');
      }
      if (
        body.anchorQuote !== plainText.slice(body.anchorStart!, body.anchorEnd!)
      ) {
        throw new BadRequestException('Anchor does not match the post text');
      }
    }

    return this._postRepository.createComment(
      post.organizationId,
      userId,
      post.id,
      body.content,
      {
        displayName: userId ? undefined : body.displayName!.trim(),
        parentId: body.parentId,
        anchorStart: hasStart ? body.anchorStart : undefined,
        anchorEnd: hasStart ? body.anchorEnd : undefined,
        anchorQuote: hasStart ? body.anchorQuote : undefined,
      }
    );
  }

  private async verifyRecaptcha(token: string | undefined, ip: string) {
    if (!process.env.RECAPTCHA_SECRET_KEY) {
      return;
    }

    if (!token) {
      throw new BadRequestException('Captcha verification failed');
    }

    const result = await (
      await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          secret: process.env.RECAPTCHA_SECRET_KEY,
          response: token,
          remoteip: ip,
        }),
      })
    ).json();

    if (!result?.success) {
      throw new BadRequestException('Captcha verification failed');
    }
  }

  async resolveComment(orgId: string, commentId: string, resolved: boolean) {
    const comment = await this._postRepository.getCommentById(commentId);
    if (!comment || comment.post.organizationId !== orgId) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.parentId) {
      throw new BadRequestException('Only root comments can be resolved');
    }

    return this._postRepository.setCommentResolved(
      commentId,
      resolved ? new Date() : null
    );
  }

  // A comment anchored to a span of text keeps its quote but loses the
  // highlight once the span no longer reads the same on the new content.
  async detachStaleAnchors(posts: { id: string; content: string }[]) {
    for (const post of posts) {
      const anchored = await this._postRepository.getAnchoredCommentsForPost(
        post.id
      );
      if (!anchored.length) {
        continue;
      }

      const plainText = postContentPlainText(post.content);
      const stale = anchored
        .filter(
          (c) => c.anchorQuote !== plainText.slice(c.anchorStart!, c.anchorEnd!)
        )
        .map((c) => c.id);

      if (stale.length) {
        await this._postRepository.detachAnchorsForPost(post.id, stale);
      }
    }
  }

  getTags(orgId: string) {
    return this._postRepository.getTags(orgId);
  }

  createTag(orgId: string, body: CreateTagDto) {
    return this._postRepository.createTag(orgId, body);
  }

  editTag(id: string, orgId: string, body: CreateTagDto) {
    return this._postRepository.editTag(id, orgId, body);
  }

  deleteTag(id: string, orgId: string) {
    return this._postRepository.deleteTag(id, orgId);
  }
}
