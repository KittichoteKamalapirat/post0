import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';

@Injectable()
export class AgentRunRepository {
  constructor(
    private _agentNote: PrismaRepository<'agentNote'>,
    private _integration: PrismaRepository<'integration'>,
    private _post: PrismaRepository<'post'>
  ) {}

  // The channel is read without its workspace, because the public page has no
  // workspace. Only what the page shows is selected, never the tokens.
  getChannel(id: string) {
    return this._integration.model.integration.findFirst({
      where: {
        id,
        type: 'social',
        disabled: false,
        deletedAt: null,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        providerIdentifier: true,
      },
    });
  }

  getPublishedPosts(channel: string, from: Date) {
    return this._post.model.post.findMany({
      where: {
        integrationId: channel,
        state: 'PUBLISHED',
        parentPostId: null,
        deletedAt: null,
        releaseURL: { not: null },
        // 'missing' is a post that never became public on its platform
        releaseId: { not: 'missing' },
        publishDate: { gte: from, lte: new Date() },
      },
      select: {
        id: true,
        content: true,
        publishDate: true,
        releaseURL: true,
      },
      orderBy: { publishDate: 'asc' },
    });
  }

  getNotes(channel: string) {
    return this._agentNote.model.agentNote.findMany({
      where: { integrationId: channel },
      select: { day: true, text: true },
      orderBy: { day: 'desc' },
    });
  }

  saveNote(channel: string, day: number, text: string) {
    return this._agentNote.model.agentNote.upsert({
      where: { integrationId_day: { integrationId: channel, day } },
      create: { integrationId: channel, day, text },
      update: { text },
      select: { day: true, text: true },
    });
  }
}
