import { Prisma } from '@prisma/client';
import { ConflictException } from '@nestjs/common';
import { carriedInspirations } from '@post0/nestjs-libraries/database/prisma/organizations/workspace-content';
import { orgPrefix } from './media.key';
import { UploadFactory } from './upload.factory';

// Run inside the merge transaction before changing organizationId. R2 copies
// use a deterministic destination so retries never overwrite native uploads.
// Only the caller can remove the old prefix, after a successful commit.
export async function relocateWorkspaceFiles(
  tx: Prisma.TransactionClient,
  sourceId: string,
  targetId: string,
  storage = UploadFactory.createStorage()
) {
  const where: { organizationId: string; deletedAt: null } = {
    organizationId: sourceId,
    deletedAt: null,
  };
  const media = await tx.media.findMany({
    where,
    select: { id: true, name: true, path: true, thumbnail: true, status: true },
  });
  if (media.some((file) => file.status === 'processing')) {
    throw new ConflictException('Wait for uploads to finish before merging.');
  }
  // Local storage uses global dated paths and follows the Media row.
  if (!storage.removeOrganizationFiles) return;
  if (
    !storage.copyFile ||
    !storage.publicUrl ||
    sourceId === targetId ||
    ![sourceId, targetId].every((id) => /^[a-zA-Z0-9_-]+$/.test(id))
  ) {
    throw new ConflictException('Unable to move workspace files.');
  }

  const from = orgPrefix(sourceId);
  const to = orgPrefix(targetId) + 'merged/' + sourceId + '/';
  const keys = new Set<string>();
  const publicPrefix = storage.publicUrl(from);
  function relocate(value: string): string;
  function relocate(value: string | null): string | null;
  function relocate(value: string | null) {
    if (!value?.includes(from)) return value;
    // Match whole values in the serialized attachments, including thumbnails.
    // Preserve unrelated external URLs, even if they contain a similar path.
    return value
      .split('"')
      .map((part) => {
        if (!part.startsWith(publicPrefix) && !part.startsWith(from))
          return part;
        const [suffix] = part
          .slice(part.indexOf(from) + from.length)
          .split(/[?#]/);
        if (
          !/^(?:merged\/[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(
            suffix
          )
        ) {
          throw new ConflictException(
            'This workspace has unsupported media paths.'
          );
        }
        keys.add(from + suffix);
        return part.replace(from, to);
      })
      .join('"');
  }
  for (const file of media) {
    const data = {
      name: relocate(file.name),
      path: relocate(file.path),
      thumbnail: relocate(file.thumbnail),
    };
    if (data.path.includes(from) || data.thumbnail?.includes(from)) {
      throw new ConflictException(
        'An upload uses an older storage address. Keep this workspace separate.'
      );
    }
    if (
      data.name !== file.name ||
      data.path !== file.path ||
      data.thumbnail !== file.thumbnail
    ) {
      await tx.media.update({
        where: { id: file.id },
        data,
        select: { id: true },
      });
    }
  }
  const channels = await tx.integration.findMany({
    where,
    select: { id: true, picture: true },
  });
  for (const channel of channels) {
    const picture = relocate(channel.picture);
    if (picture !== channel.picture) {
      await tx.integration.update({
        where: { id: channel.id },
        data: { picture },
        select: { id: true },
      });
    }
  }
  const drafts = await tx.post.findMany({
    where,
    select: { id: true, image: true, settings: true },
  });
  for (const draft of drafts) {
    const data = {
      image: relocate(draft.image),
      settings: relocate(draft.settings),
    };
    if (data.image !== draft.image || data.settings !== draft.settings) {
      await tx.post.update({
        where: { id: draft.id },
        data,
        select: { id: true },
      });
    }
  }
  for (const inspiration of await carriedInspirations(tx, sourceId, targetId)) {
    const cover = relocate(inspiration.cover);
    if (cover !== inspiration.cover) {
      await tx.inspiration.update({
        where: { id: inspiration.id },
        data: { cover },
        select: { id: true },
      });
    }
  }
  for (const key of keys) {
    await storage.copyFile(key, to + key.slice(from.length));
  }
}
