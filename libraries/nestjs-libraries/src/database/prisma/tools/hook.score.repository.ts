import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { HookKind } from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';

@Injectable()
export class HookScoreRepository {
  constructor(
    private _hookScore: PrismaRepository<'hookScore'>,
    private _hookScorePosts: PrismaRepository<'hookScorePosts'>,
    private _post: PrismaRepository<'post'>
  ) {}

  create(
    organizationId: string,
    lines: { line: string; score: number; kind: HookKind }[]
  ) {
    return this._hookScore.model.hookScore.createManyAndReturn({
      data: lines.map((line) => ({ ...line, organizationId })),
      select: { id: true, line: true, score: true, kind: true },
    });
  }

  // False when the workspace has no such score or none of the posts
  async link(organizationId: string, id: string, postIds: string[]) {
    const [found, posts] = await Promise.all([
      this._hookScore.model.hookScore.findFirst({
        where: { id, organizationId },
        select: { id: true },
      }),
      this._post.model.post.findMany({
        where: { id: { in: postIds }, organizationId, deletedAt: null },
        select: { id: true },
      }),
    ]);
    if (!found || !posts.length) {
      return false;
    }
    await this._hookScorePosts.model.hookScorePosts.createMany({
      data: posts.map((post) => ({ postId: post.id, hookScoreId: id })),
      skipDuplicates: true,
    });
    return true;
  }

  getForPosts(organizationId: string, postIds: string[], lines: string[]) {
    return this._hookScore.model.hookScore.findMany({
      where: {
        organizationId,
        OR: [
          { posts: { some: { postId: { in: postIds } } } },
          { line: { in: lines } },
        ],
      },
      select: {
        line: true,
        score: true,
        kind: true,
        createdAt: true,
        posts: { select: { postId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Posts made with a scored line that are too new to judge
  getWaiting(organizationId: string, integrationId: string, after: Date) {
    return this._post.model.post.findMany({
      where: {
        organizationId,
        integrationId,
        parentPostId: null,
        deletedAt: null,
        state: { in: ['QUEUE', 'PUBLISHED'] },
        publishDate: { gt: after },
        hookScore: { isNot: null },
      },
      select: {
        id: true,
        publishDate: true,
        hookScore: {
          select: { hookScore: { select: { line: true, score: true } } },
        },
      },
      orderBy: { publishDate: 'asc' },
      take: 20,
    });
  }
}
