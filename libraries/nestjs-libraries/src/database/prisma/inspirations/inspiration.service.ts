import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import {
  InspirationRepository,
  InspirationRow,
} from '@post0/nestjs-libraries/database/prisma/inspirations/inspiration.repository';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { LinkInformation } from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import {
  linkLookupSignal,
  readPublicUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';
import {
  GetInspirationsDto,
  SaveInspirationDto,
  UpdateInspirationDto,
} from '@post0/nestjs-libraries/dtos/inspirations/inspiration.dto';
import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
const { fileTypeFromBuffer } = require('file-type');

const LOOKUP_CACHE_SECONDS = 10 * 60;
const COVER_MAX_BYTES = 2 * 1024 * 1024;
const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type Inspiration = {
  id: string;
  url: string;
  platform: string;
  title: string | null;
  author: string | null;
  cover: string | null;
  note: string | null;
  usedAt: string | null;
  createdAt: string;
  channelIds: string[];
};

type LinkLookup = { platform: string; link: LinkInformation };

const toInspiration = (row: InspirationRow): Inspiration => ({
  id: row.id,
  url: row.url,
  platform: row.platform,
  title: row.title,
  author: row.author,
  cover: row.cover,
  note: row.note,
  usedAt: row.usedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  channelIds: row.channels.map((channel) => channel.integrationId),
});

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

@Injectable()
export class InspirationService {
  private storage = UploadFactory.createStorage();

  constructor(
    private _inspirationRepository: InspirationRepository,
    private _integrationManager: IntegrationManager
  ) {}

  // What a pasted link is, without saving anything
  async preview(orgId: string, url: string) {
    const { platform, link } = await this.lookup(url);
    const saved = await this._inspirationRepository.getByUrl(orgId, link.url);

    return {
      url: link.url,
      platform,
      title: link.title ?? null,
      author: link.author ?? null,
      cover: link.cover?.url ?? null,
      saved: saved && !saved.deletedAt ? toInspiration(saved) : null,
    };
  }

  async list(orgId: string, query: GetInspirationsDto) {
    const { pages, results } = await this._inspirationRepository.list(
      orgId,
      query,
      query.page ?? 1
    );

    return { pages, results: results.map(toInspiration) };
  }

  // Saving a link that is already saved changes nothing. A removed link
  // saved again starts over, the way a new one does.
  async save(orgId: string, body: SaveInspirationDto) {
    const { platform, link } = await this.lookup(body.url);
    const channelIds = await this.channels(orgId, body.channelIds);

    const existing = await this._inspirationRepository.getByUrl(
      orgId,
      link.url
    );
    if (existing && !existing.deletedAt) {
      return { inspiration: toInspiration(existing), created: false };
    }

    // The cover of a removed link is kept, it was copied when it was saved
    const kept = existing?.cover;
    const cover = kept ?? (await this.keepCover(orgId, link.cover));
    const values = {
      platform,
      url: link.url,
      title: link.title ?? existing?.title ?? undefined,
      author: link.author ?? existing?.author ?? undefined,
      cover: cover ?? undefined,
      note: body.note?.trim() || undefined,
    };

    const saved = await this.write(orgId, existing?.id, values, channelIds);
    if (saved) {
      return { inspiration: toInspiration(saved), created: true };
    }

    // Another request saved the same link first, it keeps what it saved
    if (cover && !kept && link.cover?.expires) {
      await this.discardCover(cover);
    }
    const winner = await this._inspirationRepository.getByUrl(orgId, link.url);
    if (!winner || winner.deletedAt) {
      throw new ConflictException('This link just changed, try again.');
    }
    return { inspiration: toInspiration(winner), created: false };
  }

  async update(orgId: string, id: string, body: UpdateInspirationDto) {
    const current = await this.live(orgId, id);
    const channelIds =
      body.channelIds && (await this.channels(orgId, body.channelIds));

    const updated = await this._inspirationRepository.update(
      orgId,
      id,
      {
        ...(body.note !== undefined && { note: body.note?.trim() || null }),
        ...(body.used !== undefined && {
          usedAt: body.used ? current.usedAt ?? new Date() : null,
        }),
      },
      channelIds
    );
    if (!updated) {
      throw new NotFoundException('Inspiration not found.');
    }

    return toInspiration(await this.live(orgId, id));
  }

  async remove(orgId: string, id: string) {
    await this.existing(orgId, id);
    await this._inspirationRepository.remove(orgId, id);
    return { id };
  }

  async restore(orgId: string, id: string) {
    await this.existing(orgId, id);
    await this._inspirationRepository.restore(orgId, id);
    return toInspiration(await this.live(orgId, id));
  }

  // The first Post0 platform that knows the link answers for it. A lookup is
  // kept for a few minutes: the same link is previewed and then saved, and
  // every lookup reaches out to another service. One that found nothing is not
  // kept, the platform may answer the next time.
  private async lookup(href: string): Promise<LinkLookup> {
    let url: URL;
    try {
      url = new URL(href.trim());
    } catch {
      throw this.unsupportedLink();
    }

    const key = `inspiration:link:${createHash('sha256')
      .update(url.href)
      .digest('hex')}`;
    const cached = await ioRedis.get(key);
    if (cached) {
      return JSON.parse(cached);
    }

    for (const provider of this._integrationManager.getLinkInformationProviders()) {
      const link = await provider.linkInformation!(url);
      if (link) {
        const found = { platform: provider.identifier, link };
        if (link.title || link.cover) {
          await ioRedis.set(
            key,
            JSON.stringify(found),
            'EX',
            LOOKUP_CACHE_SECONDS
          );
        }
        return found;
      }
    }

    throw this.unsupportedLink();
  }

  private unsupportedLink() {
    const names = this._integrationManager
      .getLinkInformationProviders()
      .map((provider) => provider.name);
    const list =
      names.length > 1
        ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
        : names.join('');

    return new BadRequestException(`Post0 can save ${list} links.`);
  }

  private async channels(orgId: string, ids: string[] = []) {
    const unique = [...new Set(ids)];
    if (!unique.length) {
      return [];
    }

    const connected = await this._inspirationRepository.connectedChannelIds(
      orgId,
      unique
    );
    if (connected.length !== unique.length) {
      throw new BadRequestException('Choose channels from this workspace.');
    }
    return unique;
  }

  // Undefined when another request wrote the same link first
  private async write(
    orgId: string,
    removedId: string | undefined,
    values: Parameters<InspirationRepository['create']>[1],
    channelIds: string[]
  ) {
    if (removedId) {
      const revived = await this._inspirationRepository.revive(
        orgId,
        removedId,
        values,
        channelIds
      );
      return revived
        ? this._inspirationRepository.getById(orgId, removedId)
        : undefined;
    }

    try {
      return await this._inspirationRepository.create(
        orgId,
        values,
        channelIds
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        return undefined;
      }
      throw error;
    }
  }

  // A cover whose address expires is copied to the workspace's own storage as
  // a small image, the others are kept as the address. Saving goes on
  // without a cover when it cannot be copied.
  private async keepCover(
    orgId: string,
    cover: LinkInformation['cover']
  ): Promise<string | undefined> {
    if (!cover || !cover.expires) {
      return cover?.url;
    }

    const image = await readPublicUrl(cover.url, {
      signal: linkLookupSignal(),
      maxBytes: COVER_MAX_BYTES + 1,
      accept: 'image/*',
    });
    if (image?.status !== 200 || image.body.length > COVER_MAX_BYTES) {
      return undefined;
    }

    const type = await fileTypeFromBuffer(image.body);
    if (!COVER_TYPES.includes(type?.mime)) {
      return undefined;
    }

    return this.storage
      .uploadSimple(
        `data:${type.mime};base64,${image.body.toString('base64')}`,
        orgId
      )
      .catch((err) => {
        console.log('Failed to copy inspiration cover:', cover.url, err);
        return undefined;
      });
  }

  private async discardCover(cover: string) {
    await this.storage.removeFile(cover).catch((err) => {
      console.log('Failed to remove inspiration cover:', cover, err);
    });
  }

  private async existing(orgId: string, id: string) {
    const row = await this._inspirationRepository.getById(orgId, id);
    if (!row) {
      throw new NotFoundException('Inspiration not found.');
    }
    return row;
  }

  private async live(orgId: string, id: string) {
    const row = await this.existing(orgId, id);
    if (row.deletedAt) {
      throw new NotFoundException('Inspiration not found.');
    }
    return row;
  }
}
