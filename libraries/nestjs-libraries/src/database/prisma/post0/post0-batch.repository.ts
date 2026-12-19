import { ConflictException, ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { Prisma, Post0Batch, Post } from '@prisma/client';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';
import { containsVideo } from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import { consumeDraft } from './shared-draft.repository';
import type { DraftRef } from './shared-draft';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

export type Post0BatchWithPosts = Post0Batch & { posts: Post[] };

@Injectable()
export class Post0BatchRepository {
  constructor(private prisma: PrismaService) {}

  getByKey(organizationId: string, idempotencyKey: string) {
    return this.prisma.post0Batch.findUnique({
      where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
      include: { posts: true },
    });
  }

  getAccount(organizationId: string) {
    return this.prisma.post0Account.findUnique({ where: { organizationId } });
  }

  // Videos in the UTC month of `date`: each Post0 batch that has not failed,
  // and each other save (one Post.batchId, however many channels) that is
  // not a draft. Autopost does not count, nor do deleted posts.
  // excludeBatchIds may hold Post.batchId and Post0Batch ids alike.
  async countVideos(
    organizationId: string,
    date: Date,
    excludeBatchIds: string[] = [],
    tx: Prisma.TransactionClient = this.prisma
  ) {
    return (await this.monthlyVideoBatches(organizationId, date, excludeBatchIds, tx)).size;
  }

  // A destination can move to another month independently of the other
  // channels, so the batch's original usedFreeQuota flag cannot decide access.
  // Keep already published videos first, then reserve slots in save order.
  private async monthlyVideoBatches(
    organizationId: string,
    date: Date,
    excludeBatchIds: string[],
    tx: Prisma.TransactionClient
  ) {
    const month = dayjs.utc(date).startOf('month');
    const publishDate = { gte: month.toDate(), lt: month.add(1, 'month').toDate() };
    const rows = await tx.post.findMany({
      where: {
        organizationId,
        publishDate,
        deletedAt: null,
        state: { not: 'DRAFT' },
        image: { contains: '.mp4', mode: 'insensitive' },
        OR: [
          {
            creationMethod: 'POST0',
            post0BatchId: { not: null, notIn: excludeBatchIds },
            post0Batch: { state: { not: 'FAILED' } },
          },
          {
            creationMethod: { notIn: ['POST0', 'AUTOPOST'] },
            batchId: { not: null, notIn: excludeBatchIds },
          },
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        batchId: true, post0BatchId: true, image: true, state: true,
        error: true, releaseId: true,
      },
    });
    const published = new Set<string>();
    const reserved = new Set<string>();
    for (const row of rows) {
      const id = row.post0BatchId ?? row.batchId;
      if (!id || !containsVideo(row.image)) continue;
      // Only explicit rejections are safe to refund. Unknown outcomes and
      // failures after a successful publish (e.g. a reply) keep the slot.
      if (row.releaseId || row.state === 'PUBLISHED') {
        published.add(id);
      } else if (row.state !== 'ERROR' || !row.error?.startsWith('POST0_SAFE_FAILURE:')) {
        reserved.add(id);
      }
    }
    return new Set([...published, ...reserved]);
  }

  async hasFreeSlot(organizationId: string, date: Date, batchId: string, limit: number) {
    const batches = await this.monthlyVideoBatches(organizationId, date, [], this.prisma);
    const index = [...batches].indexOf(batchId);
    // A batch without video rows (photos or text) does not require Pro.
    return index === -1 || index < limit;
  }

  async create(
    organizationId: string,
    userId: string,
    idempotencyKey: string,
    requestHash: string,
    body: CreatePostDto,
    hasPro: boolean,
    freeVideosPerMonth: number,
    sourceDraft?: DraftRef
  ): Promise<Post0BatchWithPosts> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.post0Batch.findUnique({
        where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
        include: { posts: true },
      });
      if (existing) {
        if (existing.requestHash !== requestHash || existing.userId !== userId) {
          throw new ConflictException('Idempotency key was used for another batch.');
        }
        return existing;
      }

      const membership = await tx.userOrganization.findFirst({
        where: { organizationId, userId, disabled: false },
        select: { id: true },
      });
      if (!membership) throw new ForbiddenException('Organization access required.');

      const ready = await tx.integration.count({
        where: {
          organizationId,
          id: { in: body.posts.map(post => post.integration.id) },
          deletedAt: null, disabled: false, refreshNeeded: false, inBetweenSteps: false,
        },
      });
      if (ready !== body.posts.length) {
        throw new ForbiddenException('A channel needs to be reconnected or enabled.');
      }

      const account = await tx.post0Account.findUnique({ where: { organizationId } });
      if (!account) {
        await tx.post0Account.create({ data: { organizationId, payerUserId: userId } });
      }

      const publishDate = body.type === 'now' ? new Date() : new Date(body.date);
      const requested = body.posts.flatMap(post => post.value[0].image);
      const usedFreeQuota = !containsVideo(requested) ||
        (await this.countVideos(organizationId, publishDate, [], tx)) < freeVideosPerMonth;
      if (!usedFreeQuota && !hasPro) {
        throw new HttpException('Post0 Pro is required.', 402);
      }

      const media = await tx.media.findMany({
        where: { id: { in: requested.map(file => file.id) }, organizationId, deletedAt: null },
        select: { id: true, path: true },
      });
      if (media.length !== new Set(requested.map(file => file.id)).size ||
          requested.some(item => !media.some(file => file.id === item.id && file.path === item.path))) {
        throw new ForbiddenException('The media does not belong to this workspace.');
      }
      if (sourceDraft) await consumeDraft(tx, organizationId, sourceDraft);

      const batch = await tx.post0Batch.create({
        data: {
          organizationId, userId, idempotencyKey, requestHash,
          mode: body.type,
          usedFreeQuota,
        },
      });
      const posts: Post[] = [];
      for (const item of body.posts) {
        const post = await tx.post.create({
          data: {
            organizationId,
            integrationId: item.integration.id,
            post0BatchId: batch.id,
            creationMethod: 'POST0',
            state: 'QUEUE',
            publishDate,
            content: item.value[0].content,
            delay: 0,
            group: batch.id,
            image: JSON.stringify(item.value[0].image),
            settings: JSON.stringify(item.settings),
          },
        });
        posts.push(post);
      }
      return { ...batch, posts };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  getPostContext(postId: string) {
    return this.prisma.post.findUnique({
      where: { id: postId },
      select: {
        id: true, organizationId: true, creationMethod: true, post0BatchId: true,
        publishDate: true, batchId: true,
        post0Batch: { select: { id: true, userId: true, usedFreeQuota: true, state: true } },
      },
    });
  }

  async recordPublished(postId: string) {
    const post = await this.getPostContext(postId);
    if (!post?.post0BatchId) return;
    await this.prisma.post0Batch.update({
      where: { id: post.post0BatchId },
      data: { state: 'CONSUMED' },
    });
  }

  async releaseIfAllSafelyFailed(postId: string) {
    const post = await this.getPostContext(postId);
    if (!post?.post0BatchId) return;
    await this.prisma.$transaction(async (tx) => {
      const batch = await tx.post0Batch.findUnique({
        where: { id: post.post0BatchId! },
        include: { posts: { select: { state: true, error: true, releaseId: true } } },
      });
      if (!batch || batch.state === 'CONSUMED') return;
      if (batch.posts.length > 0 && batch.posts.every((item) =>
        !item.releaseId && item.state === 'ERROR' && item.error?.startsWith('POST0_SAFE_FAILURE:')
      )) {
        await tx.post0Batch.update({
          where: { id: batch.id },
          data: { state: 'FAILED' },
        });
      }
    });
  }
}
