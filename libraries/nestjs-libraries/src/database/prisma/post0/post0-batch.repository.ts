import { ConflictException, ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { Prisma, Post0Batch, Post } from '@prisma/client';
import { PrismaService } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { consumeDraft } from './shared-draft.repository';
import { DraftRef } from './shared-draft';
import { CreatePostDto } from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';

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

  getFreeClaim(organizationId: string) {
    return this.prisma.post0Batch.findUnique({
      where: { freeClaimOrganizationId: organizationId },
    });
  }

  async create(
    organizationId: string,
    userId: string,
    idempotencyKey: string,
    requestHash: string,
    body: CreatePostDto,
    hasPro: boolean,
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

      const account = await tx.post0Account.findUnique({ where: { organizationId } });
      if (!account) {
        await tx.post0Account.create({ data: { organizationId, payerUserId: userId } });
      }

      const freeClaim = await tx.post0Batch.findUnique({
        where: { freeClaimOrganizationId: organizationId },
        select: { id: true },
      });
      if ((body.type === 'schedule' || freeClaim) && !hasPro) {
        throw new HttpException('Post0 Pro is required.', 402);
      }

      const requested = body.posts[0].value[0].image;
      const media = await tx.media.findMany({
        where: { id: { in: requested.map(({ id }) => id) }, organizationId, deletedAt: null },
        select: { id: true, path: true },
      });
      const owned = new Map(media.map(({ id, path }) => [id, path]));
      if (requested.some(({ id, path }) => owned.get(id) !== path)) {
        throw new ForbiddenException('The media does not belong to this workspace.');
      }

      if (sourceDraft) await consumeDraft(tx, organizationId, sourceDraft);
      const batch = await tx.post0Batch.create({
        data: {
          organizationId, userId, idempotencyKey, requestHash,
          mode: body.type,
          freeClaimOrganizationId: body.type === 'now' && !freeClaim && !hasPro ? organizationId : null,
        },
      });
      const publishDate = body.type === 'now' ? new Date() : new Date(body.date);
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
        post0Batch: { select: { id: true, userId: true, freeClaimOrganizationId: true, state: true } },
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
          data: { state: 'FAILED', freeClaimOrganizationId: null },
        });
      }
    });
  }
}
