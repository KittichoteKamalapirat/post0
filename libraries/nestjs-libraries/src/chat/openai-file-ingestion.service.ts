import { BadRequestException, Injectable } from '@nestjs/common';
import { Readable } from 'stream';
import { extname } from 'path';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';
import { isSafePublicHttpsUrl } from '@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import {
  keyBelongsToOrg,
  mediaKeyFromUrl,
  newMediaKey,
} from '@post0/nestjs-libraries/upload/media.key';
import { asUploadType } from '@post0/nestjs-libraries/upload/custom.upload.validation';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fileTypeFromBuffer } = require('file-type');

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
const LIBRARY_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const UPLOAD_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};
export const MCP_UPLOAD_MIME_TYPES = Object.keys(UPLOAD_EXTENSIONS) as [
  string,
  ...string[]
];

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

  // A presigned PUT for an MCP client that has the file locally (Codex,
  // Claude Code, a cron job). The signature pins the type and exact size, and
  // the returned fileUrl goes back through ingestImage / ingestVideo like any
  // other link, so the same type sniffing and limits apply
  async createUploadUrl(
    organizationId: string,
    mimeType: string,
    size: number
  ) {
    const extension = UPLOAD_EXTENSIONS[mimeType];
    if (!extension) {
      throw new BadRequestException(
        'Only JPEG, PNG, WebP or MP4 files can be uploaded.'
      );
    }
    const maxBytes =
      mimeType === 'video/mp4' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!Number.isInteger(size) || size <= 0 || size > maxBytes) {
      throw new BadRequestException(
        mimeType === 'video/mp4'
          ? 'Videos must be between 1 byte and 1 GB.'
          : 'Images must be between 1 byte and 10 MB.'
      );
    }
    if (!this.storage.signUploadUrl || !this.storage.publicUrl) {
      throw new BadRequestException(
        'Direct uploads need cloud storage. Pass a public HTTPS link instead.'
      );
    }
    const key = newMediaKey(extension, organizationId);
    return {
      uploadUrl: await this.storage.signUploadUrl(key, mimeType, size),
      method: 'PUT' as const,
      headers: { 'Content-Type': mimeType, 'Content-Length': String(size) },
      fileUrl: this.storage.publicUrl(key),
      expiresAt: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    };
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
    // Already in this workspace's media library (for example from the upload
    // widget): use it as is, so it is neither copied nor removed below
    const existing = await this.libraryMedia(
      organizationId,
      file.download_url,
      kind
    );
    if (existing) {
      return existing;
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

    const detected = asUploadType(
      await fileTypeFromBuffer(Buffer.concat(prefix))
    );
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
      detected.ext,
      organizationId
    );
    let media;
    try {
      media = await this.mediaService.saveFile(
        organizationId,
        uploaded.filename,
        uploaded.path,
        file.file_name || uploaded.originalname
      );
    } catch (error) {
      await this.storage.removeFile(uploaded.path).catch(() => undefined);
      throw error;
    }
    await this.removeDirectUpload(organizationId, file.download_url);
    return media;
  }

  private async libraryMedia(
    organizationId: string,
    url: string,
    kind: 'video' | 'image'
  ) {
    const prefix = this.storage.publicUrl?.('');
    if (!prefix || !url.startsWith(prefix)) return null;
    if (!keyBelongsToOrg(mediaKeyFromUrl(url), organizationId)) return null;
    const media = await this.mediaService.getMediaByPath(organizationId, url);
    if (!media) return null;

    const extension = extname(new URL(url).pathname).toLowerCase();
    if (
      kind === 'video'
        ? extension !== '.mp4'
        : !LIBRARY_IMAGE_EXTENSIONS.has(extension)
    ) {
      throw new BadRequestException(
        kind === 'video'
          ? 'Only MP4 video uploads are supported.'
          : 'Only JPEG, PNG, or WebP images are supported.'
      );
    }
    const status = this.mediaService.toUploadStatus(media);
    if (status.status === 'processing') {
      throw new BadRequestException(
        'This file is still being prepared. Try again in about 10 seconds.'
      );
    }
    if (status.status !== 'ready') {
      throw new BadRequestException(
        status.error || 'This file could not be prepared for publishing.'
      );
    }
    return { id: media.id, name: media.name, path: media.path };
  }

  // A file sent through createUploadUrl has now been copied into the media
  // library, so its staging object is dropped instead of staying public
  private async removeDirectUpload(organizationId: string, url: string) {
    const prefix = this.storage.publicUrl?.('');
    if (!prefix || !url.startsWith(prefix)) return;
    const key = mediaKeyFromUrl(url);
    if (!keyBelongsToOrg(key, organizationId)) return;
    await this.storage.removeFile(key).catch(() => undefined);
  }
}
