import {
  BadRequestException, ConflictException, HttpException,
  Injectable, ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Post0BatchRepository } from './post0-batch.repository';
import { Post0AccessService } from './post0-access.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';
import { draftRef } from './shared-draft';
import { countLength } from '@post0/helpers/utils/count.length';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import { POST0_MAX_DESTINATIONS_PER_BATCH, isPost0Platform, POST0_CAPTION_LIMITS, validateBatchPhotos, validateBatchSettings, containsVideo } from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import { Prisma } from '@prisma/client';

export { POST0_MAX_DESTINATIONS_PER_BATCH };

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
        !Array.isArray(rawBody.posts) || rawBody.posts.length < 1 ||
        rawBody.posts.length > POST0_MAX_DESTINATIONS_PER_BATCH ||
        rawBody.shortLink !== false || !Array.isArray(rawBody.tags) || rawBody.tags.length !== 0) {
      throw new BadRequestException(
        `Post0 accepts one media batch of up to ${POST0_MAX_DESTINATIONS_PER_BATCH} destinations.`
      );
    }
    if (rawBody.posts.some(post => typeof post?.integration?.id !== 'string' ||
        (post.type !== undefined && post.type !== rawBody.type))) {
      throw new BadRequestException('Invalid batch destination.');
    }
    const { sourceDraft, ...request } = rawBody;
    const source = draftRef.optional().safeParse(sourceDraft);
    if (!source.success) throw new BadRequestException('Invalid source draft.');
    const body = await this.posts.mapTypeToPost(request, organizationId);
    const first = body.posts[0].value?.[0]?.image;
    const media = Array.isArray(first) && containsVideo(first.slice(0, 1))
      ? first.slice(0, 1) : first;
    const isVideo = Array.isArray(media) && media.length === 1 && containsVideo(media);
    if (!isVideo && (!Array.isArray(media) || media.length < 1 || media.length > 10 ||
        !media.every(item => /\.(?:jpe?g|png|webp)$/i.test(item?.path?.split(/[?#]/)[0])) ||
        new Set(media.map(item => item.id)).size !== media.length)) {
      throw new BadRequestException('Choose one MP4 video or up to ten distinct photos.');
    }
    const integrations = new Set<string>();
    for (const post of body.posts) {
      const platform = (post.settings as any)?.__type;
      if (!isPost0Platform(platform) || integrations.has(post.integration.id) ||
          post.group || post.value?.length !== 1 ||
          post.value[0]?.id || !Array.isArray(post.value[0]?.image)) {
        throw new BadRequestException('Choose each account once, on a supported platform.');
      }
      const caption = stripHtmlValidation('normal', post.value[0].content, true);
      if (countLength(platform, caption) > POST0_CAPTION_LIMITS[platform]) {
        throw new BadRequestException('Invalid caption length.');
      }
      validateBatchSettings(platform, post.settings as any);
      if (!isVideo) validateBatchPhotos(platform, post.settings as any, media.length);
      let images = post.value[0].image;
      if (isVideo && platform === 'pinterest') {
        if (images.length !== 2 || !images[1]?.id || images[1].id === media[0].id ||
            !/\.(?:jpe?g|png|webp)$/i.test(images[1].path?.split(/[?#]/)[0] ?? '')) {
          throw new BadRequestException('A video Pin requires a cover image.');
        }
        images = images.slice(0, 1);
      }
      if (images.length !== media.length || images.some((image, i) =>
          image?.id !== media[i].id || image.path !== media[i].path)) {
        throw new BadRequestException('Use the same media in the same order for each destination.');
      }
      integrations.add(post.integration.id);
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
    const withinQuota = !isVideo || await this.access.withinFreeQuota(organizationId, [
      body.type === 'now' ? new Date() : new Date(body.date),
    ]);
    const hasPro = !withinQuota && await this.access.hasActivePro(organizationId);
    if (!withinQuota && !hasPro) {
      throw new HttpException('Post0 Pro is required.', 402);
    }

    let batch;
    try {
      batch = await this.repository.create(
        organizationId, userId, idempotencyKey, requestHash, body, hasPro,
        await this.access.freeVideosFor(organizationId), source.data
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
        'post0WorkflowV113'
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
    const nativeBatch = post.creationMethod === 'POST0';
    if (!this.access.enabled()) return nativeBatch ? 'unavailable' : 'allowed';
    if (post.creationMethod === 'AUTOPOST') return 'allowed';
    if (nativeBatch && !post.post0Batch) return 'inactive';
    const batchId = post.post0BatchId ?? post.batchId;
    // Legacy posts from before batch IDs were introduced have no reservation.
    if (!batchId) return nativeBatch ? 'inactive' : 'allowed';
    if (post.post0Batch?.state !== 'FAILED' && await this.repository.hasFreeSlot(
      post.organizationId, post.publishDate, batchId,
      await this.access.freeVideosFor(post.organizationId)
    )) return 'allowed';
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
