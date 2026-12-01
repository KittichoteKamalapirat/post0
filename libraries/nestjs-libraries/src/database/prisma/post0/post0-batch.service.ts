import {
  BadRequestException, ConflictException, ForbiddenException, HttpException,
  Injectable, ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Post0BatchRepository } from './post0-batch.repository';
import { Post0AccessService } from './post0-access.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';
import { isPost0Platform } from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import { Prisma } from '@prisma/client';

// One video can go to several accounts, including more than one on the same platform.
export const POST0_MAX_DESTINATIONS_PER_BATCH = 10;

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
    rawBody: CreatePostDto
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
        `Post0 accepts one video batch of up to ${POST0_MAX_DESTINATIONS_PER_BATCH} destinations.`
      );
    }
    const body = await this.posts.mapTypeToPost(rawBody, organizationId);
    const integrations = new Set<string>();
    for (const post of body.posts) {
      const platform = (post.settings as any)?.__type;
      if (!isPost0Platform(platform) || integrations.has(post.integration.id) ||
          post.group || post.value.length !== 1 ||
          post.value[0].id || post.value[0].image?.length !== 1) {
        throw new BadRequestException('Choose each account once, on a supported platform.');
      }
      integrations.add(post.integration.id);
    }

    const requestHash = createHash('sha256').update(JSON.stringify({
      type: body.type,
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
    const account = await this.repository.getAccount(organizationId);
    if (account && account.payerUserId !== userId) {
      throw new ForbiddenException('This Post0 workspace belongs to another account.');
    }
    const freeClaim = await this.repository.getFreeClaim(organizationId);
    let hasPro = false;
    try {
      hasPro = await this.access.hasActivePro(userId);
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
        organizationId, userId, idempotencyKey, requestHash, body, hasPro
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
        'post0WorkflowV112'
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
      return await this.access.hasActivePro(batch.userId) ? 'allowed' : 'inactive';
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
