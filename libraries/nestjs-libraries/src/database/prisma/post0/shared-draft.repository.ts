import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { PrismaService } from '../prisma.service';
import {
  assertCurrent,
  DraftInput,
  draftHTML,
  DraftRef,
  draftSelect,
  sharedDraft,
} from './shared-draft';

function draftKeys(id: string): Prisma.PostWhereInput {
  return { OR: [{ batchId: id }, { batchId: null, group: id }] };
}

function rows(
  tx: Prisma.TransactionClient,
  organizationId: string,
  id?: string
) {
  return tx.post.findMany({
    where: {
      organizationId,
      state: 'DRAFT',
      deletedAt: null,
      parentPostId: null,
      integration: { organizationId, deletedAt: null },
      ...(id ? draftKeys(id) : {}),
    },
    select: draftSelect,
    orderBy: { id: 'asc' },
  });
}

export async function consumeDraft(
  tx: Prisma.TransactionClient,
  organizationId: string,
  ref: DraftRef
) {
  const existing = await rows(tx, organizationId, ref.id);
  assertCurrent(existing, ref);
  const result = await tx.post.updateMany({
    where: {
      organizationId,
      state: 'DRAFT',
      deletedAt: null,
      OR: existing.map(({ id, updatedAt }) => ({ id, updatedAt })),
    },
    data: { deletedAt: new Date() },
  });
  if (result.count !== existing.length)
    throw new ConflictException('Refresh this draft.');
}

@Injectable()
export class SharedDraftRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(org: string) {
    return rows(this.prisma, org);
  }

  delete(org: string, ref: DraftRef) {
    return this.write(async (tx) => {
      await consumeDraft(tx, org, ref);
      return { id: ref.id };
    });
  }

  save(organizationId: string, draft: DraftInput) {
    return this.write(async (tx) => {
      const { id, version, destinations, text } = draft;
      const current = await rows(tx, organizationId, id);
      const channels = await tx.integration.findMany({
        where: {
          organizationId,
          deletedAt: null,
          id: { in: destinations.map((d) => d.integrationId) },
        },
        select: { id: true, providerIdentifier: true },
      });
      const files = await tx.media.findMany({
        where: {
          organizationId,
          deletedAt: null,
          id: { in: draft.media.map((m) => m.id) },
        },
        select: { id: true, path: true, thumbnail: true },
      });
      if (
        !destinations.every((d) =>
          channels.some(
            (c) =>
              c.id === d.integrationId && c.providerIdentifier === d.provider
          )
        )
      ) {
        throw new ForbiddenException('The draft channel is unavailable.');
      }
      const media = draft.media.map((m) => {
        const owned = files.find((f) => f.id === m.id && f.path === m.path);
        if (!owned)
          throw new ForbiddenException('The draft media is unavailable.');
        return owned;
      });
      if (current.length) {
        const saved = sharedDraft(current);
        // A timed-out PUT can be retried without duplicating a draft or overwriting a newer edit.
        if (
          saved.editable &&
          saved.text === text &&
          isDeepStrictEqual(saved.media, media) &&
          destinations.length === saved.destinations.length &&
          destinations.every((d) =>
            saved.destinations.some((s) => isDeepStrictEqual(d, s))
          )
        )
          return saved;
        assertCurrent(current, { id, version });
      } else if (
        version ||
        (await tx.post.findFirst({
          where: { organizationId, ...draftKeys(id) },
          select: { id: true },
        }))
      ) {
        throw new ConflictException('This draft no longer exists.');
      }
      const removed = current.filter(
        (row) =>
          !destinations.some((d) => d.integrationId === row.integrationId)
      );
      if (removed.length) {
        await tx.post.updateMany({
          where: {
            organizationId,
            state: 'DRAFT',
            id: { in: removed.map((row) => row.id) },
          },
          data: { deletedAt: new Date() },
        });
      }
      for (const destination of destinations) {
        const { integrationId, provider, settings } = destination;
        const previous = current.find(
          (row) => row.integrationId === integrationId
        );
        const data = {
          batchId: id,
          content: draftHTML(text),
          image: JSON.stringify(media),
          // Threads has no native options. Preserve the disabled web reply template.
          settings:
            provider === 'threads' && previous?.settings
              ? previous.settings
              : JSON.stringify({ ...settings, __type: provider }),
        };
        if (previous) {
          await tx.post.update({
            where: {
              id: previous.id,
              organizationId,
              state: 'DRAFT',
              updatedAt: previous.updatedAt,
              deletedAt: null,
            },
            data,
          });
        } else {
          await tx.post.create({
            data: {
              ...data,
              organizationId,
              integrationId,
              group: randomUUID(),
              state: 'DRAFT',
              publishDate: new Date(),
              creationMethod: 'WEB',
            },
          });
        }
      }
      return sharedDraft(await rows(tx, organizationId, id));
    });
  }

  private async write<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>
  ) {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2025'].includes(error.code)
      ) {
        throw new ConflictException(
          'This draft changed. Refresh before continuing.'
        );
      }
      throw error;
    }
  }
}
