import { ConflictException, ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { Prisma, Post0Batch, Post } from '@prisma/client';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';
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
    const month = dayjs.utc(date).startOf('month');
    const publishDate = { gte: month.toDate(), lt: month.add(1, 'month').toDate() };
    const batches = await tx.post0Batch.count({
      where: {
        organizationId,
        id: { notIn: excludeBatchIds },
        state: { not: 'FAILED' },
        posts: { some: { deletedAt: null, publishDate } },
      },
    });
    const saves = await tx.post.findMany({
      where: {
        organizationId,
        deletedAt: null,
        state: { not: 'DRAFT' },
        creationMethod: { notIn: ['POST0', 'AUTOPOST'] },
        batchId: { not: null, notIn: excludeBatchIds },
        publishDate,
      },
      distinct: ['batchId'],
      select: { batchId: true },
    });
    return batches + saves.length;
  }

  async create(
    organizationId: string,
    userId: string,
    idempotencyKey: string,
    requestHash: string,
    body: CreatePostDto,
    hasPro: boolean,
    freeVideosPerMonth: number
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

      const account = await tx.post0Account.findUnique({ where: { organizationId } });
      if (account && account.payerUserId !== userId) {
        throw new ForbiddenException('This Post0 workspace belongs to another account.');
      }
      if (!account) {
        await tx.post0Account.create({ data: { organizationId, payerUserId: userId } });
      }

      const publishDate = body.type === 'now' ? new Date() : new Date(body.date);
      const usedFreeQuota =
        (await this.countVideos(organizationId, publishDate, [], tx)) < freeVideosPerMonth;
      if (!usedFreeQuota && !hasPro) {
        throw new HttpException('Post0 Pro is required.', 402);
      }

      const mediaId = body.posts[0].value[0].image[0].id;
      const media = await tx.media.findFirst({
        where: { id: mediaId, organizationId, deletedAt: null },
        select: { id: true, path: true },
      });
      if (!media || !/\.mp4(?:[?#]|$)/i.test(media.path) || body.posts.some((post) =>
        post.value[0].image[0].id !== media.id || post.value[0].image[0].path !== media.path
      )) {
        throw new ForbiddenException('The video does not belong to this workspace.');
      }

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
        include: { posts: { select: { state: true, error: true } } },
      });
      if (!batch || batch.state === 'CONSUMED') return;
      if (batch.posts.length > 0 && batch.posts.every((item) =>
        item.state === 'ERROR' && item.error?.startsWith('POST0_SAFE_FAILURE:')
      )) {
        await tx.post0Batch.update({
          where: { id: batch.id },
          data: { state: 'FAILED' },
        });
      }
    });
  }
}
