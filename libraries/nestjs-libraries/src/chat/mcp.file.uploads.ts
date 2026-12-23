import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Readable } from 'stream';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';
import { extname } from 'path';
import type { MCPServer } from '@mastra/mcp';
// Hoisted with @mastra/mcp and pinned in package.json overrides; the error has
// to be the SDK's own class for the handler to answer with its code
import { ProtocolError } from '@modelcontextprotocol/server';
import { OpenAiFileIngestionService } from '@post0/nestjs-libraries/chat/openai-file-ingestion.service';
import { getAuth } from '@post0/nestjs-libraries/chat/async.storage';
import { asUploadType } from '@post0/nestjs-libraries/upload/custom.upload.validation';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fileTypeFromBuffer } = require('file-type');

/**
 * Files a user attaches in Claude, sent straight to a Post0 tool through the
 * experimental MCP extension io.modelcontextprotocol/files (revision
 * 2026-07-28, https://claude.com/docs/connectors/building/files).
 *
 * Claude calls uploadPost0Files twice: first with each file's name, type and
 * size, which we answer with an `input_required` result holding an upload
 * link on our backend per file; Anthropic's servers then send the bytes there
 * (relayed into storage by McpFilesController), and the
 * second call (same arguments plus our sealed requestState) checks that every
 * file arrived and returns the links the post tools take as download_url.
 *
 * Claude only does this for the connector added from its directory listing,
 * to hosts Anthropic approved (post0.ai). Every other client (Codex, Cursor,
 * the dev URL) keeps the upload widget and createPost0UploadUrl.
 */
export const FILES_EXTENSION = 'io.modelcontextprotocol/files';
export const FILE_UPLOAD_TOOL = 'uploadPost0Files';

const MODERN_REVISION = '2026-07-28';
const MAX_FILES = 10;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
const STATE_LIFETIME_MS = 2 * 3600 * 1000;
const SNIFF_BYTES = 4100;

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
};
const ACCEPTED_MIME = new Set(Object.values(MIME_BY_EXTENSION));

const fileObjectSchema = {
  type: 'object',
  description:
    'An image (JPEG, PNG or WebP, up to 10 MB) or an MP4 video (up to 1 GB) the user attached.',
  'x-mcp-file': {
    accept: [...ACCEPTED_MIME],
    maxSize: MAX_VIDEO_BYTES,
  },
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 128 },
    name: { type: 'string' },
    mimeType: { type: 'string' },
    size: { type: 'integer', minimum: 0 },
    digest: {
      type: 'object',
      properties: {
        algorithm: { const: 'sha-256' },
        value: { type: 'string' },
      },
      required: ['algorithm', 'value'],
    },
  },
  required: ['id', 'mimeType', 'size'],
};

export const fileUploadToolSpec = {
  name: FILE_UPLOAD_TOOL,
  description:
    'Upload images or videos the user attached in this chat to their Post0 media library, so they can be posted. Only for apps that can send attached files to tools (such as Claude); in any other app use uploadWidgetTool, or createPost0UploadUrl for a file on this computer. ' +
    `Takes 1 to ${MAX_FILES} files: JPEG, PNG or WebP images up to 10 MB and MP4 videos up to 1 GB (MOV and other formats are refused). ` +
    'Returns each file with a download_url: pass it as download_url to createPost0VideoPost, createPost0PhotoPost or createPost0PinterestPin. Ask where and when to post if the user has not said.',
  inputSchema: {
    type: 'object',
    properties: {
      files: {
        type: 'array',
        minItems: 1,
        maxItems: MAX_FILES,
        description: 'The attached files, in the order they should be posted.',
        items: fileObjectSchema,
      },
    },
    required: ['files'],
  },
  outputSchema: {
    type: 'object',
    properties: {
      files: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            mimeType: { type: 'string' },
            download_url: { type: 'string' },
          },
          required: ['name', 'mimeType', 'download_url'],
        },
      },
    },
    required: ['files'],
  },
  annotations: {
    title: 'Upload files to Post0',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
};

type FileArgument = {
  id?: unknown;
  name?: unknown;
  mimeType?: unknown;
  size?: unknown;
  data?: unknown;
};

type StagedFile = {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
  fileUrl: string;
};

type SealedState = {
  tool: string;
  args: string;
  org: string;
  files: StagedFile[];
  exp: number;
};

type UploadLink = {
  url: string;
  mimeType: string;
  size: number;
  exp: number;
};

type ToolResult = {
  resultType?: 'complete';
  isError?: boolean;
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
};

const refuse = (text: string): ToolResult => ({
  resultType: 'complete',
  isError: true,
  content: [{ type: 'text', text }],
});

const invalidState = () =>
  new ProtocolError(
    -32602,
    'This upload is no longer valid. Send the files again.'
  );

// Arguments compared as JSON values: member order and number spelling don't matter
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as any)[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('base64url');

/** The files extension settings a call declares, {} when it declares none. */
export const declaredFileSupport = (ctx: any): { upload?: unknown } => {
  const envelope = (ctx?.mcpReq?.envelope ?? {}) as Record<string, any>;
  const version = envelope['io.modelcontextprotocol/protocolVersion'];
  if (typeof version !== 'string' || version < MODERN_REVISION) return {};
  const settings =
    envelope['io.modelcontextprotocol/clientCapabilities']?.extensions?.[
      FILES_EXTENSION
    ] ?? {};
  // a revision of the extension we don't know counts as not declared
  return settings && typeof settings === 'object' && !('revision' in settings)
    ? settings
    : {};
};

const canUpload = (declared: { upload?: unknown }) =>
  !!declared.upload &&
  typeof declared.upload === 'object' &&
  !Array.isArray(declared.upload);

// The type Claude sends comes from the name or the first bytes, and is
// application/octet-stream when it doesn't know; the bytes are checked later
const resolveMime = (file: FileArgument) => {
  const declared = String(file.mimeType || '').toLowerCase();
  if (ACCEPTED_MIME.has(declared)) return declared;
  const fromName =
    MIME_BY_EXTENSION[extname(String(file.name || '')).toLowerCase()];
  if (
    fromName &&
    (declared === '' ||
      declared === 'application/octet-stream' ||
      declared.split('/')[0] === fromName.split('/')[0])
  ) {
    return fromName;
  }
  return null;
};

@Injectable()
export class McpFileUploadService {
  constructor(private readonly fileIngestion: OpenAiFileIngestionService) {}

  private key() {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is not configured');
    return createHash('sha256').update(`post0-mcp-files:${secret}`).digest();
  }

  // AES-256-GCM: the state and the upload links round-trip through the
  // client, so they are sealed, not only signed - they name storage keys and
  // hold a presigned storage url
  private seal(value: object) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const body = Buffer.concat([
      cipher.update(JSON.stringify(value), 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
  }

  private open<T>(value: unknown): T {
    if (typeof value !== 'string' || value.length > 32000) throw invalidState();
    try {
      const raw = Buffer.from(value, 'base64url');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.key(),
        raw.subarray(0, 12)
      );
      decipher.setAuthTag(raw.subarray(12, 28));
      return JSON.parse(
        Buffer.concat([
          decipher.update(raw.subarray(28)),
          decipher.final(),
        ]).toString('utf8')
      );
    } catch {
      throw invalidState();
    }
  }

  /**
   * The upload target Claude sends the bytes to. Claude only sends files to
   * hosts Anthropic approved, and it refuses shared storage hosts such as
   * *.r2.cloudflarestorage.com, so the target is our own backend: the link
   * seals the presigned storage PUT, and relayUpload streams the body there.
   */
  private uploadTarget(uploadUrl: string, mimeType: string, size: number) {
    const backend = (process.env.NEXT_PUBLIC_BACKEND_URL || '').replace(
      /\/$/,
      ''
    );
    const token = this.seal({
      url: uploadUrl,
      mimeType,
      size,
      exp: Date.now() + STATE_LIFETIME_MS,
    } satisfies UploadLink);
    return `${backend}/mcp-files/upload/${token}`;
  }

  /** Streams a file Claude sent to an upload target into storage. */
  async relayUpload(token: string, contentLength: number, body: Readable) {
    let link: UploadLink;
    try {
      link = this.open<UploadLink>(token);
    } catch {
      throw new UnauthorizedException('This upload link is not valid.');
    }
    if (link.exp < Date.now()) {
      throw new UnauthorizedException('This upload link has expired.');
    }
    if (contentLength !== link.size) {
      throw new BadRequestException(
        'The file does not have the declared size.'
      );
    }
    // the presigned url pins the type and the exact size
    const response = await fetch(link.url, {
      method: 'PUT',
      headers: {
        'Content-Type': link.mimeType,
        'Content-Length': String(link.size),
      },
      body: body as any,
      // @ts-ignore -- undici needs it for a streamed request body
      duplex: 'half',
    }).catch(() => null);
    if (!response?.ok) {
      throw new BadRequestException('The file could not be stored.');
    }
  }

  async handle(params: any, ctx: any): Promise<any> {
    const organizationId = getAuth()?.id;
    if (!organizationId) {
      return refuse('Connect your Post0 account first.');
    }
    const files: FileArgument[] = Array.isArray(params?.arguments?.files)
      ? params.arguments.files
      : [];
    const declared = declaredFileSupport(ctx);
    if (
      !canUpload(declared) &&
      files.some((file) => Number(file?.size) > 0 && file?.data === undefined)
    ) {
      throw new ProtocolError(
        -32021,
        "This app can't send files to this connector, so the tool didn't run.",
        {
          requiredCapabilities: {
            extensions: { [FILES_EXTENSION]: { upload: {} } },
          },
        }
      );
    }

    const requestState = ctx?.mcpReq?.requestState?.();
    try {
      return requestState === undefined
        ? await this.firstCall(organizationId, params, files)
        : await this.secondCall(organizationId, params, files, requestState);
    } catch (error) {
      if (error instanceof ProtocolError) throw error;
      // the message of an unexpected error can hold a signed url
      return refuse('The upload failed. Send the files again.');
    }
  }

  private async firstCall(
    organizationId: string,
    params: any,
    files: FileArgument[]
  ) {
    if (!files.length || files.length > MAX_FILES) {
      return refuse(`Send 1 to ${MAX_FILES} files at a time.`);
    }
    const ids = new Set(files.map((file) => String(file?.id)));
    if (ids.size !== files.length) {
      return refuse('Two of the files have the same id.');
    }

    const checked: { file: FileArgument; mimeType: string; size: number }[] =
      [];
    for (const file of files) {
      const name = String(file.name || 'file');
      if (file.data !== undefined) {
        return refuse(
          `${name}: this tool takes the file itself, not its data in the call.`
        );
      }
      const size = Number(file.size);
      if (!Number.isInteger(size) || size <= 0) {
        return refuse(`${name} is empty.`);
      }
      const mimeType = resolveMime(file);
      if (!mimeType) {
        const isVideo = String(file.mimeType || '').startsWith('video/');
        return refuse(
          isVideo
            ? `${name}: Post0 takes MP4 videos only. Export it as MP4, or use the upload box (uploadWidgetTool) with "Adjust media to platform limits" on.`
            : `${name}: Post0 takes JPEG, PNG or WebP images and MP4 videos.`
        );
      }
      const limit =
        mimeType === 'video/mp4' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (size > limit) {
        return refuse(
          mimeType === 'video/mp4'
            ? `${name} is larger than 1 GB.`
            : `${name} is larger than 10 MB, the image limit.`
        );
      }
      checked.push({ file, mimeType, size });
    }

    const staged: StagedFile[] = [];
    const uploads = [];
    for (const { file, mimeType, size } of checked) {
      const target = await this.fileIngestion.createUploadUrl(
        organizationId,
        mimeType,
        size
      );
      staged.push({
        fileId: String(file.id),
        name: String(file.name || 'file'),
        mimeType,
        size,
        fileUrl: target.fileUrl,
      });
      // Claude sets Content-Length to the file's size itself; octet-stream
      // keeps our body parsers off the upload
      uploads.push({
        fileId: String(file.id),
        url: this.uploadTarget(target.uploadUrl, mimeType, size),
        headers: { 'Content-Type': 'application/octet-stream' },
        credentials: 'omit',
      });
    }

    return {
      resultType: 'input_required',
      requestState: this.seal({
        tool: FILE_UPLOAD_TOOL,
        args: sha256(canonical(params.arguments ?? {})),
        org: organizationId,
        files: staged,
        exp: Date.now() + STATE_LIFETIME_MS,
      }),
      _meta: { [FILES_EXTENSION]: { uploads } },
    };
  }

  private async secondCall(
    organizationId: string,
    params: any,
    files: FileArgument[],
    requestState: unknown
  ) {
    const state = this.open<SealedState>(requestState);
    if (
      state.tool !== FILE_UPLOAD_TOOL ||
      state.org !== organizationId ||
      state.exp < Date.now() ||
      state.args !== sha256(canonical(params.arguments ?? {})) ||
      state.files.length !== files.length
    ) {
      throw invalidState();
    }

    for (const file of state.files) {
      const problem = await this.checkArrived(file);
      if (problem) return refuse(problem);
    }

    const result = state.files.map((file) => ({
      name: file.name,
      mimeType: file.mimeType,
      download_url: file.fileUrl,
    }));
    return {
      resultType: 'complete',
      content: [
        {
          type: 'text',
          text: `Uploaded ${
            result.length === 1 ? '1 file' : `${result.length} files`
          } to Post0. Pass each download_url to the post tools: ${JSON.stringify(
            result
          )}`,
        },
      ],
      structuredContent: { files: result },
    };
  }

  // The second call doesn't prove the bytes arrived: check the size, and the
  // type from the first bytes (the post tools check it again when they copy
  // the file into the media library)
  private async checkArrived(file: StagedFile): Promise<string | null> {
    const head = await fetch(file.fileUrl, { method: 'HEAD' }).catch(
      () => null
    );
    if (!head?.ok) return `${file.name} did not arrive. Send it again.`;
    if (Number(head.headers.get('content-length')) !== file.size) {
      return `${file.name} arrived with the wrong size. Send it again.`;
    }
    const start = await fetch(file.fileUrl, {
      headers: { Range: `bytes=0-${SNIFF_BYTES - 1}` },
    }).catch(() => null);
    if (!start?.ok) return `${file.name} could not be read. Send it again.`;
    const detected = asUploadType(
      await fileTypeFromBuffer(Buffer.from(await start.arrayBuffer()))
    );
    const matches =
      file.mimeType === 'video/mp4'
        ? detected?.mime === 'video/mp4'
        : detected?.mime === file.mimeType;
    return matches
      ? null
      : `${file.name} is not a ${
          file.mimeType === 'video/mp4'
            ? 'MP4 video'
            : 'JPEG, PNG or WebP image of its declared type'
        }.`;
  }
}

/**
 * Adds uploadPost0Files to a Mastra MCPServer. Mastra's own tools/call
 * handler wraps whatever a tool returns in a complete result, so the tool is
 * served by wrapping the handlers Mastra registers on each per-request SDK
 * server instead: tools/list gains the tool spec (its file argument needs
 * `x-mcp-file`, which Mastra's schema conversion would drop) and tools/call
 * routes the tool here. The extension is advertised in server/discover.
 */
export const enableFileUploads = (
  server: MCPServer,
  uploads: McpFileUploadService
) => {
  const target = server as any;
  const register = target.registerHandlersOnServer.bind(target);
  target.registerHandlersOnServer = (instance: any) => {
    const setRequestHandler = instance.setRequestHandler.bind(instance);
    instance.setRequestHandler = (method: string, handler: any) => {
      if (method === 'tools/list') {
        return setRequestHandler(method, async (request: any, ctx: any) => {
          const result = await handler(request, ctx);
          return { ...result, tools: [...result.tools, fileUploadToolSpec] };
        });
      }
      if (method === 'tools/call') {
        return setRequestHandler(method, (request: any, ctx: any) =>
          request?.params?.name === FILE_UPLOAD_TOOL
            ? uploads.handle(request.params, ctx)
            : handler(request, ctx)
        );
      }
      return setRequestHandler(method, handler);
    };
    try {
      register(instance);
    } finally {
      instance.setRequestHandler = setRequestHandler;
    }
    instance.registerCapabilities({
      extensions: { [FILES_EXTENSION]: { upload: {} } },
    });
  };
  return server;
};
