import {
  S3Client,
  PutObjectCommand,
  CopyObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Upload } from '@aws-sdk/lib-storage';
import { Readable } from 'stream';
import 'multer';
import { mediaKeyFromUrl, newMediaKey, orgPrefix } from './media.key';
import mime from 'mime-types';
// @ts-ignore
import { getExtension } from 'mime';
import { IUploadProvider, UploadedStream } from './upload.interface';
import axios from 'axios';
import { isSafePublicHttpsUrl } from '@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { parseDataUrl } from '@post0/nestjs-libraries/upload/data.url';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fileTypeFromBuffer } = require('file-type');

const ALLOWED_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/tiff',
  'video/mp4',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
]);

class CloudflareStorage implements IUploadProvider {
  private _client: S3Client;

  constructor(
    accountID: string,
    accessKey: string,
    secretKey: string,
    private region: string,
    private _bucketName: string,
    private _uploadUrl: string
  ) {
    this._client = new S3Client({
      endpoint: `https://${accountID}.r2.cloudflarestorage.com`,
      region,
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });

    this._client.middlewareStack.add(
      (next) =>
        async (args): Promise<any> => {
          const request = args.request as RequestInit;

          // Remove checksum headers
          const headers = request.headers as Record<string, string>;
          delete headers['x-amz-checksum-crc32'];
          delete headers['x-amz-checksum-crc32c'];
          delete headers['x-amz-checksum-sha1'];
          delete headers['x-amz-checksum-sha256'];
          request.headers = headers;

          Object.entries(request.headers).forEach(
            // @ts-ignore
            ([key, value]: [string, string]): void => {
              if (!request.headers) {
                request.headers = {};
              }
              (request.headers as Record<string, string>)[key] = value;
            }
          );

          return next(args);
        },
      { step: 'build', name: 'customHeaders' }
    );
  }

  async uploadSimple(path: string, orgId?: string) {
    const dataUrl = path.startsWith('data:') ? parseDataUrl(path) : null;

    let body: Buffer;
    if (dataUrl) {
      body = dataUrl.buffer;
    } else {
      if (!(await isSafePublicHttpsUrl(path))) {
        throw new Error('Unsafe URL');
      }
      const loadImage = await fetch(path, {
        // @ts-ignore — undici option, not in lib.dom fetch types
        dispatcher: ssrfSafeDispatcher,
      });
      body = Buffer.from(await loadImage.arrayBuffer());
    }
    const detected = await fileTypeFromBuffer(body);
    if (!detected || !ALLOWED_MIME_TYPES.has(detected.mime)) {
      throw new Error('Unsupported file type.');
    }
    const safeContentType = detected.mime;
    // Post0 groups files by organization so they can be removed with it
    const key = newMediaKey(detected.ext, orgId);

    const params = {
      Bucket: this._bucketName,
      Key: key,
      Body: body,
      ContentType: safeContentType,
      ChecksumMode: 'DISABLED',
    };

    const command = new PutObjectCommand({ ...params });
    await this._client.send(command);

    return `${this._uploadUrl}/${key}`;
  }

  async uploadFile(file: Express.Multer.File, orgId?: string): Promise<any> {
    try {
      const detected = await fileTypeFromBuffer(file.buffer);
      if (!detected || !ALLOWED_MIME_TYPES.has(detected.mime)) {
        throw new Error('Unsupported file type.');
      }
      const safeContentType = detected.mime;
      const key = newMediaKey(detected.ext, orgId);
      const name = key.split('/').pop();

      // Create the PutObjectCommand to upload the file to Cloudflare R2
      const command = new PutObjectCommand({
        Bucket: this._bucketName,
        ACL: 'public-read',
        Key: key,
        Body: file.buffer,
        ContentType: safeContentType,
      });

      await this._client.send(command);

      return {
        filename: name,
        mimetype: file.mimetype,
        size: file.size,
        buffer: file.buffer,
        originalname: name,
        fieldname: 'file',
        path: `${this._uploadUrl}/${key}`,
        destination: `${this._uploadUrl}/${key}`,
        encoding: '7bit',
        stream: file.buffer as any,
      };
    } catch (err) {
      console.error('Error uploading file to Cloudflare R2:', err);
      throw err;
    }
  }

  async uploadStream(
    stream: Readable,
    mimetype: string,
    ext: string,
    orgId?: string
  ): Promise<UploadedStream> {
    try {
      if (!ALLOWED_MIME_TYPES.has(mimetype)) {
        throw new Error('Unsupported file type.');
      }
      const key = newMediaKey(ext, orgId);
      const name = key.split('/').pop();

      // Multipart upload holds only a few parts in memory at a time instead
      // of the whole body, and does not need to know the length up front
      const upload = new Upload({
        client: this._client,
        params: {
          Bucket: this._bucketName,
          ACL: 'public-read',
          Key: key,
          Body: stream,
          ContentType: mimetype,
        },
      });
      await upload.done();

      return {
        filename: name,
        mimetype,
        originalname: name,
        path: `${this._uploadUrl}/${key}`,
      };
    } catch (err) {
      console.error('Error streaming file to Cloudflare R2:', err);
      throw err;
    }
  }

  async signDownloadUrl(fileName: string) {
    return getSignedUrl(
      this._client,
      new GetObjectCommand({ Bucket: this._bucketName, Key: fileName }),
      { expiresIn: 3 * 3600 }
    );
  }

  async signUploadUrl(
    fileName: string,
    contentType: string,
    contentLength?: number
  ) {
    return getSignedUrl(
      this._client,
      new PutObjectCommand({
        Bucket: this._bucketName,
        Key: fileName,
        ContentType: contentType,
        ...(contentLength ? { ContentLength: contentLength } : {}),
      }),
      {
        expiresIn: 3 * 3600,
        ...(contentLength
          ? { signableHeaders: new Set(['content-type', 'content-length']) }
          : {}),
      }
    );
  }

  isStoredUrl(url: string) {
    const base = (this._uploadUrl || '').replace(/\/+$/, '');
    return !!base && url.startsWith(base + '/');
  }

  publicUrl(fileName: string) {
    return `${this._uploadUrl}/${fileName}`;
  }

  async readFile(fileName: string) {
    const { Body } = await this._client.send(
      new GetObjectCommand({ Bucket: this._bucketName, Key: fileName })
    );

    return Body!.transformToString();
  }

  async writeFile(fileName: string, body: string, contentType: string) {
    await this._client.send(
      new PutObjectCommand({
        Bucket: this._bucketName,
        Key: fileName,
        Body: body,
        ContentType: contentType,
      })
    );
  }

  async copyFile(sourceKey: string, targetKey: string) {
    await this._client.send(
      new CopyObjectCommand({
        Bucket: this._bucketName,
        Key: targetKey,
        CopySource: `${this._bucketName}/${sourceKey}`,
      })
    );
  }

  // Accepts either the public URL or the bare key. Post0 keys are nested
  // (orgs/<id>/<file>), so the whole path is the key, not just the last part.
  // Include processor originals and thumbnails no longer referenced by Media.
  // Never delete arbitrary client-provided URLs or the shared bucket prefix.
  async removeOrganizationFiles(organizationId: string) {
    const Prefix = orgPrefix(organizationId);
    const Bucket = this._bucketName;
    let ContinuationToken: string | undefined;
    do {
      const page = await this._client.send(
        new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken })
      );
      const Objects = (page.Contents || []).flatMap(({ Key }) =>
        Key?.startsWith(Prefix) ? [{ Key }] : []
      );
      if (Objects.length) {
        const result = await this._client.send(
          new DeleteObjectsCommand({ Bucket, Delete: { Objects } })
        );
        if (result.Errors?.length) throw new Error('Workspace media removal failed');
      }
      ContinuationToken = page.NextContinuationToken;
    } while (ContinuationToken);
  }

  async removeFile(filePath: string): Promise<void> {
    const fileName = /^https?:\/\//.test(filePath)
      ? mediaKeyFromUrl(filePath)
      : filePath.replace(/^\/+/, '');
    if (!fileName || fileName.split('/').includes('..')) {
      return;
    }

    await this._client.send(
      new DeleteObjectCommand({
        Bucket: this._bucketName,
        Key: fileName,
      })
    );
  }
}

export { CloudflareStorage };
export default CloudflareStorage;
