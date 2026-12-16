import {
  BadRequestException, ConflictException, HttpException,
  Injectable, ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { draftRef } from './shared-draft';
import { Post0BatchRepository } from './post0-batch.repository';
import { Post0AccessService } from './post0-access.service';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { CreatePostDto } from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';
import { isPost0Platform, POST0_CAPTION_LIMITS, POST0_PLATFORM_IDENTIFIERS } from '@gitroom/nestjs-libraries/integrations/post0-platform.policy';
import { Prisma } from '@prisma/client';

@Injectable()
export class Post0BatchService {
  constructor(
    private repository: Post0BatchRepository,
    private access: Post0AccessService,
    private posts: PostsService
  ) {}

  async create(
    organizationId: string,
    userId: string,
    idempotencyKey: string,
    rawBody: CreatePostDto & { sourceDraft?: unknown }
  ) {
    this.access.assertEnabled();
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey || '')) {
      throw new BadRequestException('A stable Idempotency-Key is required.');
    }
    if (!rawBody || !['now', 'schedule'].includes(rawBody.type) ||
        !Array.isArray(rawBody.posts) || rawBody.posts.length < 1 || rawBody.posts.length > POST0_PLATFORM_IDENTIFIERS.length ||
        rawBody.shortLink !== false || !Array.isArray(rawBody.tags) || rawBody.tags.length !== 0) {
      throw new BadRequestException('Choose one media batch with one destination per supported platform.');
    }
    if (rawBody.posts.some((post) =>
      typeof post?.integration?.id !== 'string' ||
      (post.type !== undefined && post.type !== rawBody.type)
    )) {
      throw new BadRequestException('Invalid batch destination.');
    }
    const { sourceDraft, ...request } = rawBody;
    const source = draftRef.optional().safeParse(sourceDraft);
    if (!source.success) throw new BadRequestException('Invalid source draft.');
    const body = await this.posts.mapTypeToPost(request, organizationId);
    const platforms = new Set<string>();
    const integrations = new Set<string>();
    for (const post of body.posts) {
      const platform = post.settings?.__type;
      if (!isPost0Platform(platform) || platforms.has(platform) ||
          integrations.has(post.integration.id) || post.group || post.value.length !== 1 ||
          post.value[0].id || !Array.isArray(post.value[0].image)) {
        throw new BadRequestException('Choose one destination per supported platform.');
      }
      if (post.value[0].content.length > POST0_CAPTION_LIMITS[platform]) {
        throw new BadRequestException('Invalid caption length.');
      }
      platforms.add(platform);
      integrations.add(post.integration.id);
    }
    const media = body.posts[0].value[0].image;
    const isVideo = media.length === 1 && /\.mp4$/i.test(media[0].path?.split('?')[0]);
    if (!isVideo) {
      if (media.length < 1 || media.length > 10 ||
          !media.every(({ path }) => /\.jpe?g$/i.test(path?.split('?')[0])) ||
          new Set(media.map(({ id }) => id)).size !== media.length) {
        throw new BadRequestException('Choose one MP4 video or up to ten distinct JPEG photos.');
      }
      for (const { settings } of body.posts) {
        if (settings.__type === 'youtube' ||
            (settings.__type === 'instagram-standalone' && settings.post_type !== 'post')) {
          throw new BadRequestException('Photos require a photo channel and Instagram feed posts.');
        }
        if (settings.__type === 'x' && media.length > 4) {
          throw new BadRequestException('X accepts up to four photos.');
        }
      }
    }
    for (const post of body.posts.slice(1)) {
      const images = post.value[0].image;
      if (images.length !== media.length || images.some(({ id, path }, index) =>
        id !== media[index].id || path !== media[index].path
      )) {
        throw new BadRequestException('Use the same media in the same order for each destination.');
      }
    }

    const requestHash = createHash('sha256').update(JSON.stringify({
      type: body.type,
      sourceDraft: source.data,
      date: body.type === 'schedule' ? body.date : null,
      posts: body.posts.map((post) => ({
        integration: post.integration.id,
        content: post.value[0].content,
        image: post.value[0].image,
        settings: post.settings,
      })),
    })).digest('hex');

    const previous = await this.repository.getByKey(organizationId, idempotencyKey);
    if (previous) return this.existing(previous, userId, requestHash);
    if (body.type === 'schedule' && (!Number.isFinite(Date.parse(body.date)) ||
        Date.parse(body.date) <= Date.now() + 60_000)) {
      throw new BadRequestException('Scheduled date must be in the future.');
    }
    const freeClaim = await this.repository.getFreeClaim(organizationId);
    let hasPro = false;
    try {
      hasPro = await this.access.hasActivePro(organizationId);
    } catch (error) {
      if (body.type === 'schedule' || freeClaim || !(error instanceof ServiceUnavailableException)) {
        throw error;
      }
    }
    if ((body.type === 'schedule' || freeClaim) && !hasPro) {
      throw new HttpException('Post0 Pro is required.', 402);
    }

    let batch;
    try {
      batch = await this.repository.create(
        organizationId, userId, idempotencyKey, requestHash, body, hasPro, source.data
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code)) {
        const retry = await this.repository.getByKey(organizationId, idempotencyKey);
        if (retry) return this.existing(retry, userId, requestHash);
        throw new ConflictException('Another Post0 batch was created. Retry the request.');
      }
      throw error;
    }

    for (const post of batch.posts) {
      const integration = body.posts.find((item) => item.integration.id === post.integrationId)!;
      await this.posts.startWorkflow(
        (integration.settings as any).__type, post.id, organizationId, post.state,
        'postWorkflowV106'
      );
    }
    return this.result(batch);
  }

  private existing(batch: { userId: string; requestHash: string; posts: Array<{ id: string; integrationId: string }> }, userId: string, requestHash: string) {
    if (batch.userId !== userId || batch.requestHash !== requestHash) {
      throw new ConflictException('Idempotency key was used for another batch.');
    }
    return this.result(batch);
  }

  private result(batch: { posts: Array<{ id: string; integrationId: string }> }) {
    return batch.posts.map((post) => ({ postId: post.id, integration: post.integrationId }));
  }

  async dispatchDecision(postId: string): Promise<'allowed' | 'inactive' | 'unavailable'> {
    const post = await this.repository.getPostContext(postId);
    if (!post) return 'inactive';
    if (post.creationMethod !== 'POST0') return 'allowed';
    if (!this.access.enabled()) return 'unavailable';
    const batch = post.post0Batch;
    if (!batch) return 'inactive';
    if (batch.freeClaimOrganizationId && batch.state !== 'FAILED') return 'allowed';
    try {
      return await this.access.hasActivePro(post.organizationId) ? 'allowed' : 'inactive';
    } catch (error) {
      if (error instanceof ServiceUnavailableException) return 'unavailable';
      throw error;
    }
  }

  recordPublished(postId: string) {
    return this.repository.recordPublished(postId);
  }

  releaseIfAllSafelyFailed(postId: string) {
    return this.repository.releaseIfAllSafelyFailed(postId);
  }
}
