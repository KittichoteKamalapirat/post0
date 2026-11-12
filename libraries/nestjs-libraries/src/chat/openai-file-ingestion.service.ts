import { BadRequestException, Injectable } from '@nestjs/common';
import { Readable } from 'stream';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import { isSafePublicHttpsUrl } from '@gitroom/nestjs-libraries/dtos/webhooks/webhook.url.validator';
import { ssrfSafeDispatcher } from '@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fromBuffer } = require('file-type');

export interface OpenAiFileParameter {
  download_url: string;
  file_id: string;
  mime_type?: string;
  file_name?: string;
}

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const TYPE_SNIFF_BYTES = 4100;
const PINTEREST_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Injectable()
export class OpenAiFileIngestionService {
  private readonly storage = UploadFactory.createStorage();

  constructor(private readonly mediaService: MediaService) {}

  async ingestVideo(organizationId: string, file: OpenAiFileParameter) {
    return this.ingestFile(organizationId, file, 'video');
  }

  async ingestImage(organizationId: string, file: OpenAiFileParameter) {
    return this.ingestFile(organizationId, file, 'image');
  }

  private async ingestFile(
    organizationId: string,
    file: OpenAiFileParameter,
    kind: 'video' | 'image'
  ) {
    const maxBytes = kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    const tooLargeMessage =
      kind === 'video'
        ? 'The uploaded video is larger than 1 GB.'
        : 'The uploaded image is larger than 10 MB.';
    if (!(await isSafePublicHttpsUrl(file.download_url))) {
      throw new BadRequestException('The uploaded file URL is not safe.');
    }
    if (file.mime_type && !file.mime_type.startsWith(`${kind}/`)) {
      throw new BadRequestException(
        kind === 'video'
          ? 'The uploaded file must be a video.'
          : 'The uploaded file must be an image.'
      );
    }

    const response = await fetch(file.download_url, {
      // OpenAI file URLs still pass through the same DNS/IP guard used by webhooks.
      // @ts-ignore -- dispatcher is an undici extension to the Fetch API.
      dispatcher: ssrfSafeDispatcher,
      redirect: 'error',
    });
    if (!response.ok || !response.body) {
      throw new BadRequestException('Could not download the uploaded file.');
    }

    const declaredSize = Number(response.headers.get('content-length') || 0);
    if (declaredSize > maxBytes) {
      await response.body.cancel();
      throw new BadRequestException(tooLargeMessage);
    }

    const source = Readable.fromWeb(response.body as any);
    const iterator = source[Symbol.asyncIterator]();
    const prefix: Buffer[] = [];
    let prefixSize = 0;
    while (prefixSize < TYPE_SNIFF_BYTES) {
      const next = await iterator.next();
      if (next.done) break;
      const chunk = Buffer.from(next.value);
      prefix.push(chunk);
      prefixSize += chunk.length;
    }

    const detected = await fromBuffer(Buffer.concat(prefix));
    if (
      !detected ||
      (kind === 'video'
        ? detected.mime !== 'video/mp4'
        : !PINTEREST_IMAGE_MIME.has(detected.mime))
    ) {
      source.destroy();
      throw new BadRequestException(
        kind === 'video'
          ? 'Only MP4 video uploads are supported.'
          : 'Only JPEG, PNG, or WebP images are supported.'
      );
    }

    const replay = Readable.from(
      (async function* () {
        let total = 0;
        for (const chunk of prefix) {
          total += chunk.length;
          if (total > maxBytes) throw new BadRequestException(tooLargeMessage);
          yield chunk;
        }
        while (true) {
          const next = await iterator.next();
          if (next.done) break;
          const chunk = Buffer.from(next.value);
          total += chunk.length;
          if (total > maxBytes) throw new BadRequestException(tooLargeMessage);
          yield chunk;
        }
      })()
    );

    const uploaded = await this.storage.uploadStream(
      replay,
      detected.mime,
      detected.ext
    );
    try {
      return await this.mediaService.saveFile(
        organizationId,
        uploaded.filename,
        uploaded.path,
        file.file_name || uploaded.originalname
      );
    } catch (error) {
      await this.storage.removeFile(uploaded.path).catch(() => undefined);
      throw error;
    }
  }
}
