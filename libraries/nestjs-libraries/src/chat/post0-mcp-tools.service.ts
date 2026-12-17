import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { validate } from 'class-validator';
import { createHash } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import {
  IntegrationManager,
  socialIntegrationList,
} from '@post0/nestjs-libraries/integrations/integration.manager';
import { getValidationSchemas } from '@post0/nestjs-libraries/chat/validation.schemas.helper';
import { checkAuth } from '@post0/nestjs-libraries/chat/auth.context';
import { isPost0Platform } from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import {
  MCP_UPLOAD_MIME_TYPES,
  OpenAiFileIngestionService,
} from '@post0/nestjs-libraries/chat/openai-file-ingestion.service';
import { makeId } from '@post0/nestjs-libraries/services/make.is';
import { AllProvidersSettings } from '@post0/nestjs-libraries/dtos/posts/providers-settings/all.providers.settings';
import { PinterestProvider } from '@post0/nestjs-libraries/integrations/social/pinterest.provider';
import { PinterestSettingsDto } from '@post0/nestjs-libraries/dtos/posts/providers-settings/pinterest.dto';

export const openAiFileParameterSchema = z
  .object({
    download_url: z.string().url(),
    file_id: z.string(),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  })
  .strict();

// Same shape for MCP clients without ChatGPT file attachments (Claude,
// Cursor, ...): they pass a public link to the video instead.
const publicFileParameterSchema = z
  .object({
    download_url: z
      .string()
      .url()
      .describe('Public HTTPS link to the MP4 video file (max 1 GB), or the path of a video uploaded with uploadWidgetTool.'),
    file_id: z
      .string()
      .describe('Any short label for the video, for example its file name.'),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  })
  .strict();

const publicImageParameterSchema = z
  .object({
    download_url: z
      .string()
      .url()
      .describe('Public HTTPS link to a JPEG, PNG, or WebP image (max 10 MB), or the path of an image uploaded with uploadWidgetTool.'),
    file_id: z.string().describe('Any short label for the image.'),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  })
  .strict();

const publicPinterestMediaParameterSchema = z
  .object({
    download_url: z
      .string()
      .url()
      .describe('Public HTTPS link to a JPEG, PNG, WebP, or MP4 file, or the path of a file uploaded with uploadWidgetTool.'),
    file_id: z.string().describe('Any short label for the media file.'),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  })
  .strict();

/**
 * chatgpt: the ChatGPT plugin surface. Its tools and schemas are what OpenAI
 *   reviewed, so change them only together with a new plugin version.
 * public: the same tools for every other MCP client.
 */
export type Post0ToolsVariant = 'chatgpt' | 'public';

type McpRequest = {
  keyHash: string;
  requestHash: string;
  immediate: boolean;
  settings?: Record<string, unknown>;
};

const idempotencyKey = z
  .string()
  .regex(/^[A-Za-z0-9._:-]{8,128}$/)
  .optional()
  .describe(
    'Generate a unique key per intended post and channel. Reuse it with identical input on retries.'
  );

// Sort nested settings but preserve carousel order. Hash the parsed input
// before generating timestamps and IDs. Never persist attachment URLs as keys.
function digest(value: unknown) {
  const canonical = JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]])
        )
      : item
  );
  return createHash('sha256').update(canonical).digest('hex');
}

const mediaResult = z.object({
  id: z.string(),
  path: z.string(),
  name: z.string(),
});
const singleResult = z.object({ media: mediaResult });
const photoResult = z.object({
  media: z.array(mediaResult),
  warning: z.string().optional(),
});

const linkHint =
  ' Use a unique idempotencyKey per destination and reuse it only for identical retries. Creation returns immediately after saving. Keep each postId. Links may take a few minutes. Call getPost0Posts with the postIds to check status instead of publishing again. A profile link is not a post permalink.';

const postStatusSchema = z.object({
  postId: z.string(),
  channelId: z.string(),
  platform: z.string(),
  state: z.enum(['QUEUE', 'PUBLISHED', 'ERROR', 'DRAFT']),
  releaseURL: z.string().nullable(),
  releaseURLIsProfile: z
    .boolean()
    .optional()
    .describe(
      'True if releaseURL opens the profile. Do not present it as a post link.'
    ),
  note: z.string().optional(),
  error: z.string().nullable(),
  publishedAt: z
    .string()
    .nullable()
    .describe('Post0 publish date in UTC for published posts.'),
});

const createdPostsSchema = {
  // Retain the original channel alias for existing clients.
  posts: z.array(postStatusSchema.extend({ integration: z.string() })),
  next: z.string().optional(),
};

const settingsSchema = z
  .record(z.any())
  .refine(
    (settings) => !Object.prototype.hasOwnProperty.call(settings, '__type'),
    {
      message: 'settings.__type is managed by Post0',
    }
  )
  .default({});

type AuthenticatedOrganization = {
  id: string;
  name?: string | null;
};

function authenticatedOrganization(
  input: unknown,
  context: unknown
): AuthenticatedOrganization {
  checkAuth(input, context);
  const serialized = (context as any)?.requestContext?.get('organization');
  if (!serialized)
    throw new UnauthorizedException('Connect your Post0 account first.');
  const organization = JSON.parse(serialized) as AuthenticatedOrganization;
  if (!organization.id?.trim())
    throw new UnauthorizedException('Post0 account identity is unavailable.');
  return organization;
}

function organizationId(input: unknown, context: unknown): string {
  return authenticatedOrganization(input, context).id;
}

// Chat attachments never reach an MCP server, so on the public surface the
// post tools send the model to the upload widget for files the user attached
const ATTACHMENT_HINT =
  ' If the user attached an image or video in the chat, or wants to use a file from their device, it cannot be passed here directly: call uploadWidgetTool first, ask the user to drop the same file into the upload box, then use the path it returns as download_url.';

function contentHtml(title: string, description: string) {
  const escape = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (character) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        }[character]!)
    );
  return [title, description]
    .filter(Boolean)
    .map((value) => `<p>${escape(value)}</p>`)
    .join('');
}

function isMcpConnectablePlatform(identifier: string): boolean {
  return (
    isPost0Platform(identifier) &&
    !!socialIntegrationList
      .find((provider) => provider.identifier === identifier)
      ?.isConnectable()
  );
}

// The first comment goes out as a reply right after the post, on platforms
// whose provider can comment (Instagram, Facebook, Threads, LinkedIn, X).
const firstCommentSchema = z
  .string()
  .trim()
  .min(1)
  .max(2200)
  .optional()
  .describe(
    'Optional first comment, posted right after the post. Only for channels that support comments: Instagram, Facebook, Threads, LinkedIn and X.'
  );

function firstCommentValue(
  providerIdentifier: string,
  firstComment: string | undefined
) {
  if (!firstComment) return [];
  const provider = socialIntegrationList.find(
    (item) => item.identifier === providerIdentifier
  );
  if (!provider?.comment)
    throw new BadRequestException(
      'This channel does not support a first comment.'
    );
  return [
    {
      content: contentHtml('', firstComment),
      id: makeId(10),
      delay: 0,
      image: [] as { id: string; path: string }[],
    },
  ];
}

@Injectable()
export class Post0McpToolsService {
  constructor(
    private readonly integrationService: IntegrationService,
    private readonly integrationManager: IntegrationManager,
    private readonly postsService: PostsService,
    private readonly fileIngestion: OpenAiFileIngestionService
  ) {}

  private request(
    org: string,
    tool: string,
    input: {
      idempotencyKey?: string;
      type?: string;
      settings?: Record<string, unknown>;
    }
  ) {
    if (!input.idempotencyKey) return undefined;
    return {
      keyHash: digest([org, input.idempotencyKey]),
      requestHash: digest([tool, input]),
      immediate: input.type === 'now',
      settings: input.settings,
    };
  }

  private async replay<T extends typeof singleResult | typeof photoResult>(
    org: string,
    request: McpRequest | undefined,
    schema: T
  ) {
    if (!request) return;
    const post = await this.postsService.getMcpReceipt(org, request.keyHash);
    if (!post?.mcpReceipt) return;
    if (post.mcpReceipt.requestHash !== request.requestHash) {
      throw new ConflictException(
        'This idempotencyKey was already used for a different post.'
      );
    }
    if (post.deletedAt) {
      throw new ConflictException(
        'The original post was deleted. Use a new key for a new post.'
      );
    }
    const result: z.infer<T> = schema.parse(post.mcpReceipt.result);
    const [row] = await this.postsService.getPostStatuses(
      org,
      [post.id],
      false
    );
    const note =
      row.state === 'QUEUE' || row.state === 'DRAFT'
        ? this.pendingNote(row.platform, request.settings)
        : undefined;
    return {
      ...result,
      posts: [
        { ...row, integration: row.channelId, ...(note ? { note } : {}) },
      ],
      ...(request.immediate ? this.followUp(row) : {}),
    };
  }

  private pendingNote(
    platform: string,
    settings: Record<string, unknown> = {}
  ) {
    return socialIntegrationList
      .find((provider) => provider.identifier === platform)
      ?.pendingPublicationNote?.(settings);
  }

  private followUp(row: z.infer<typeof postStatusSchema>) {
    return row.state === 'QUEUE' ||
      (row.state === 'PUBLISHED' &&
        (!row.releaseURL || row.releaseURLIsProfile))
      ? {
          next: 'Call getPost0Posts with the returned postIds to check status. Do not publish again.',
        }
      : {};
  }

  private async submit<T extends typeof singleResult | typeof photoResult>(
    org: string,
    request: McpRequest | undefined,
    schema: T,
    result: z.infer<T>,
    body: Parameters<PostsService['createPost']>[1],
    platform: string,
    settings: Record<string, unknown> = {}
  ) {
    let created: { postId: string; integration: string }[];
    try {
      created = await this.postsService.createPost(
        org,
        body,
        'MCP',
        false,
        undefined,
        request && {
          keyHash: request.keyHash,
          requestHash: request.requestHash,
          result,
        }
      );
    } catch (error) {
      // A racing create may have committed after our initial lookup.
      if (request) {
        const previous = await this.replay(org, request, schema);
        if (previous) return previous;
      }
      throw error;
    }
    const note = this.pendingNote(platform, settings);
    const posts: z.infer<typeof createdPostsSchema.posts> = created.map(
      (item) => ({
        ...item,
        ...(note ? { note } : {}),
        channelId: item.integration,
        platform,
        state: body.type === 'draft' ? 'DRAFT' : 'QUEUE',
        releaseURL: null,
        error: null,
        publishedAt: null,
      })
    );
    return {
      ...result,
      posts,
      ...(body.type === 'now' && posts.length ? this.followUp(posts[0]) : {}),
    };
  }

  tools(variant: Post0ToolsVariant = 'chatgpt') {
    const fileSchema =
      variant === 'chatgpt'
        ? openAiFileParameterSchema
        : publicFileParameterSchema;
    const imageFileSchema =
      variant === 'chatgpt'
        ? openAiFileParameterSchema
        : publicImageParameterSchema;
    const pinterestMediaFileSchema =
      variant === 'chatgpt'
        ? openAiFileParameterSchema
        : publicPinterestMediaParameterSchema;
    return {
      getPost0Profile: createTool({
        id: 'getPost0Profile',
        description:
          'Return the Post0 profile represented by the authenticated connection. The opaque id remains stable across reconnections and display-name changes.',
        mcp: {
          annotations: {
            title: 'Get Post0 profile',
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
          _meta: {
            'openai/profile': true,
            securitySchemes: [{ type: 'oauth2', scopes: ['mcp:read'] }],
          },
        },
        inputSchema: z.object({}).strict(),
        outputSchema: z
          .object({
            id: z
              .string()
              .min(1)
              .regex(/\S/)
              .describe(
                'Opaque profile identifier, unique within Post0 and unchanged across token refresh, reconnection, and display-metadata changes.'
              ),
            name: z
              .string()
              .describe('Display name for the authenticated profile.')
              .optional(),
          })
          .strict(),
        execute: async (input, context) => {
          const organization = authenticatedOrganization(input, context);
          return {
            id: organization.id,
            ...(organization.name?.trim()
              ? { name: organization.name.trim() }
              : {}),
          };
        },
      }),
      listPost0Channels: createTool({
        id: 'listPost0Channels',
        description:
          'List connected channels on platforms enabled for this Post0 account. Supported platforms include Instagram, TikTok, YouTube, Facebook Pages, Threads, LinkedIn, X, and Pinterest. Check each channel’s disabled flag before posting.',
        mcp: {
          annotations: {
            title: 'List Post0 channels',
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
          _meta: {
            securitySchemes: [{ type: 'oauth2', scopes: ['mcp:read'] }],
          },
        },
        inputSchema: z.object({}),
        outputSchema: z.object({
          channels: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              platform: z.string(),
              disabled: z.boolean(),
            })
          ),
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          const channels = await this.integrationService.getIntegrationsList(
            org
          );
          return {
            channels: channels
              .filter((channel) =>
                isMcpConnectablePlatform(channel.providerIdentifier)
              )
              .map((channel) => ({
                id: channel.id,
                name: channel.name,
                platform: channel.providerIdentifier,
                disabled: channel.disabled,
              })),
          };
        },
      }),
      inspectPost0Channel: createTool({
        id: 'inspectPost0Channel',
        description:
          'Inspect the current posting rules and provider settings for one connected Post0 channel before creating a post.',
        mcp: {
          annotations: {
            title: 'Inspect Post0 channel requirements',
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
          _meta: {
            securitySchemes: [{ type: 'oauth2', scopes: ['mcp:read'] }],
          },
        },
        inputSchema: z.object({ channelId: z.string() }),
        outputSchema: z.object({
          channel: z.object({
            id: z.string(),
            name: z.string(),
            platform: z.string(),
          }),
          rules: z.string(),
          maxLength: z.number(),
          settings: z.any(),
          tools: z.array(z.any()),
          boards: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          const channel = await this.integrationService.getIntegrationById(
            org,
            input.channelId
          );
          if (
            !channel ||
            channel.deletedAt ||
            !isMcpConnectablePlatform(channel.providerIdentifier)
          )
            throw new BadRequestException('Post0 channel not found.');
          const provider = socialIntegrationList.find(
            (item) => item.identifier === channel.providerIdentifier
          )!;
          const schemas = provider.dto
            ? getValidationSchemas()[provider.dto.name]
            : undefined;
          return {
            channel: {
              id: channel.id,
              name: channel.name,
              platform: channel.providerIdentifier,
            },
            rules:
              this.integrationManager.getAllRulesDescription()[
                provider.identifier
              ] || '',
            maxLength: provider.maxLength(false),
            ...(provider instanceof PinterestProvider && !channel.disabled
              ? { boards: await provider.boards(channel.token) }
              : {}),
            settings: schemas || 'No additional settings required',
            tools:
              this.integrationManager.getAllTools()[provider.identifier] || [],
          };
        },
      }),
      getPost0Posts: createTool({
        id: 'getPost0Posts',
        description:
          "Check whether posts went live and get their public links. Links can take a few minutes after a 'now' post.",
        mcp: {
          annotations: {
            title: 'Check Post0 post status and links',
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: true,
          },
          _meta: {
            securitySchemes: [{ type: 'oauth2', scopes: ['mcp:read'] }],
          },
        },
        inputSchema: z
          .object({
            postIds: z.array(z.string().trim().min(1).max(128)).min(1).max(20),
          })
          .strict(),
        outputSchema: z.object({ posts: z.array(postStatusSchema) }),
        execute: async (input, context) => ({
          posts: await this.postsService.getPostStatuses(
            organizationId(input, context),
            input.postIds
          ),
        }),
      }),
      createPost0VideoPost: createTool({
        id: 'createPost0VideoPost',
        description:
          'Create a Post0 video draft, scheduled post, or immediate post for one connected channel other than Pinterest (use createPost0PinterestPin for Pinterest). Inspect the channel first and provide its required settings. For Instagram, settings.is_trial_reel shares the Reel with non-followers first, and settings.collaborators invites up to 3 accounts as collaborators. Add firstComment to post a comment right after the video, and coverFile to set the Instagram Reel cover or YouTube thumbnail.' +
          linkHint +
          (variant === 'public' ? ATTACHMENT_HINT : ''),
        mcp: {
          annotations: {
            title: 'Create Post0 video post',
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: true,
          },
          _meta: {
            'openai/fileParams': ['file', 'coverFile'],
            securitySchemes: [
              { type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] },
            ],
          },
        },
        inputSchema: z.object({
          idempotencyKey,
          channelId: z.string(),
          file: fileSchema,
          title: z.string().min(2).max(100),
          description: z.string().default(''),
          type: z.enum(['draft', 'schedule', 'now']).default('draft'),
          date: z.string().datetime().optional(),
          settings: settingsSchema,
          firstComment: firstCommentSchema,
          coverFile: imageFileSchema
            .optional()
            .describe(
              'Optional JPEG or PNG cover image: the Instagram Reel cover or the YouTube thumbnail. Other platforms ignore it.'
            ),
        }),
        outputSchema: z.object({
          ...createdPostsSchema,
          ...singleResult.shape,
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          const request = this.request(org, 'createPost0VideoPost', input);
          if (request) {
            const previous = await this.replay(org, request, singleResult);
            if (previous) return previous;
          }
          if (input.type === 'schedule' && !input.date)
            throw new BadRequestException(
              'A UTC date is required for a scheduled post.'
            );
          const channel = await this.integrationService.getIntegrationById(
            org,
            input.channelId
          );
          if (
            !channel ||
            channel.deletedAt ||
            !isMcpConnectablePlatform(channel.providerIdentifier) ||
            channel.providerIdentifier === 'pinterest'
          )
            throw new BadRequestException('Post0 channel not found.');
          if (channel.disabled)
            throw new BadRequestException('This Post0 channel is disabled.');

          const provider = socialIntegrationList.find(
            (item) => item.identifier === channel.providerIdentifier
          )!;
          const providerSettings: AllProvidersSettings = {
            ...input.settings,
            ...(channel.providerIdentifier === 'youtube' &&
            !input.settings.title
              ? { title: input.title }
              : {}),
            __type: channel.providerIdentifier,
          } as AllProvidersSettings;
          if (provider.dto) {
            const errors = await validate(
              plainToInstance(provider.dto, providerSettings)
            );
            if (errors.length) {
              throw new BadRequestException({
                message: 'Invalid channel settings.',
                errors: errors.map(({ property, constraints }) => ({
                  property,
                  constraints,
                })),
              });
            }
          }

          const comment = firstCommentValue(
            channel.providerIdentifier,
            input.firstComment
          );
          // The small cover first, so a bad cover doesn't leave a video behind
          const cover = input.coverFile
            ? await this.fileIngestion.ingestImage(org, input.coverFile)
            : undefined;
          const media = await this.fileIngestion.ingestVideo(org, input.file);
          return this.submit(
            org,
            request,
            singleResult,
            {
              media: { id: media.id, path: media.path, name: media.name },
            },
            {
              date: input.date || new Date().toISOString(),
              type: input.type,
              shortLink: false,
              tags: [],
              posts: [
                {
                  integration: channel,
                  group: makeId(10),
                  settings: providerSettings,
                  value: [
                    {
                      content: contentHtml('', input.description || input.title),
                      id: makeId(10),
                      delay: 0,
                      image: [
                        {
                          id: media.id,
                          path: media.path,
                          ...(cover ? { thumbnail: cover.path } : {}),
                        },
                      ],
                    },
                    ...comment,
                  ],
                },
              ],
            },
            channel.providerIdentifier,
            input.settings
          );
        },
      }),
      createPost0PinterestPin: createTool({
        id: 'createPost0PinterestPin',
        description:
          'Create an image or video Pin draft, scheduled Pin, or immediate Pin on a connected Pinterest account. Video Pins require a cover image. Use a board ID returned by inspectPost0Channel.' +
          linkHint +
          (variant === 'public' ? ATTACHMENT_HINT : ''),
        mcp: {
          annotations: {
            title: 'Create Pinterest Pin',
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: true,
          },
          _meta: {
            'openai/fileParams': ['file', 'coverFile'],
            securitySchemes: [
              { type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] },
            ],
          },
        },
        inputSchema: z
          .object({
            idempotencyKey,
            channelId: z.string(),
            boardId: z.string().regex(/^\d+$/),
            mediaType: z.enum(['image', 'video']).default('image'),
            file: pinterestMediaFileSchema,
            coverFile: imageFileSchema.optional(),
            title: z.string().min(2).max(100),
            description: z.string().max(500).default(''),
            link: z.string().url().optional(),
            type: z.enum(['draft', 'schedule', 'now']).default('draft'),
            date: z.string().datetime().optional(),
          })
          .superRefine((value, context) => {
            if (value.mediaType === 'video' && !value.coverFile) {
              context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['coverFile'],
                message: 'A video Pin requires a cover image.',
              });
            }
            if (value.mediaType === 'image' && value.coverFile) {
              context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['coverFile'],
                message: 'Cover images are only used for video Pins.',
              });
            }
          }),
        outputSchema: z.object({
          ...createdPostsSchema,
          ...singleResult.shape,
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          const request = this.request(org, 'createPost0PinterestPin', input);
          if (request) {
            const previous = await this.replay(org, request, singleResult);
            if (previous) return previous;
          }
          if (input.type === 'schedule' && !input.date)
            throw new BadRequestException(
              'A UTC date is required for a scheduled post.'
            );
          const channel = await this.integrationService.getIntegrationById(
            org,
            input.channelId
          );
          if (
            !channel ||
            channel.deletedAt ||
            channel.providerIdentifier !== 'pinterest' ||
            !isMcpConnectablePlatform(channel.providerIdentifier)
          )
            throw new BadRequestException('Pinterest channel not found.');
          if (channel.disabled)
            throw new BadRequestException(
              'This Pinterest channel is disabled.'
            );

          const providerSettings: AllProvidersSettings = {
            __type: 'pinterest',
            board: input.boardId,
            title: input.title,
            ...(input.link ? { link: input.link } : {}),
          } as AllProvidersSettings;
          const errors = await validate(
            plainToInstance(PinterestSettingsDto, providerSettings)
          );
          if (errors.length) {
            throw new BadRequestException({
              message: 'Invalid Pinterest settings.',
              errors: errors.map(({ property, constraints }) => ({
                property,
                constraints,
              })),
            });
          }

          const media =
            input.mediaType === 'video'
              ? await this.fileIngestion.ingestVideo(org, input.file)
              : await this.fileIngestion.ingestImage(org, input.file);
          const cover = input.coverFile
            ? await this.fileIngestion.ingestImage(org, input.coverFile)
            : undefined;
          return this.submit(
            org,
            request,
            singleResult,
            {
              media: { id: media.id, path: media.path, name: media.name },
            },
            {
              date: input.date || new Date().toISOString(),
              type: input.type,
              shortLink: false,
              tags: [],
              posts: [
                {
                  integration: channel,
                  group: makeId(10),
                  settings: providerSettings,
                  value: [
                    {
                      content: contentHtml('', input.description || input.title),
                      id: makeId(10),
                      delay: 0,
                      image: [
                        { id: media.id, path: media.path },
                        ...(cover ? [{ id: cover.id, path: cover.path }] : []),
                      ],
                    },
                  ],
                },
              ],
            },
            channel.providerIdentifier
          );
        },
      }),
      createPost0PhotoPost: createTool({
        id: 'createPost0PhotoPost',
        description:
          'Create a Post0 photo post (a single image or a photo carousel / slideshow, in order) as a draft, scheduled post, or immediate post for one connected channel other than Pinterest (use createPost0PinterestPin for Pinterest). Inspect the channel first and provide its required settings. For TikTok, settings.content_posting_method "UPLOAD" sends the slideshow to the TikTok app inbox as a draft instead of publishing it. Add firstComment to post a comment right after the photos.' +
          linkHint +
          (variant === 'public' ? ATTACHMENT_HINT : ''),
        mcp: {
          annotations: {
            title: 'Create Post0 photo post',
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: true,
          },
          _meta: {
            'openai/fileParams': ['images'],
            securitySchemes: [
              { type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] },
            ],
          },
        },
        inputSchema: z.object({
          idempotencyKey,
          channelId: z.string(),
          images: z
            .array(imageFileSchema)
            .min(1)
            .max(35)
            .describe('The images in slide order.'),
          title: z
            .string()
            .max(100)
            .default('')
            .describe('Optional first line of the caption.'),
          description: z.string().default('').describe('The caption.'),
          type: z.enum(['draft', 'schedule', 'now']).default('draft'),
          date: z.string().datetime().optional(),
          settings: settingsSchema,
          firstComment: firstCommentSchema,
        }),
        outputSchema: z.object({
          ...createdPostsSchema,
          media: photoResult.shape.media,
          warning: z
            .string()
            .optional()
            .describe(
              'Set when the post was saved as a draft but would be refused on publish, for example an image Instagram cannot take. Tell the user.'
            ),
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          const request = this.request(org, 'createPost0PhotoPost', input);
          if (request) {
            const previous = await this.replay(org, request, photoResult);
            if (previous) return previous;
          }
          if (input.type === 'schedule' && !input.date)
            throw new BadRequestException(
              'A UTC date is required for a scheduled post.'
            );
          const channel = await this.integrationService.getIntegrationById(
            org,
            input.channelId
          );
          if (
            !channel ||
            channel.deletedAt ||
            !isMcpConnectablePlatform(channel.providerIdentifier) ||
            channel.providerIdentifier === 'pinterest'
          )
            throw new BadRequestException('Post0 channel not found.');
          if (channel.disabled)
            throw new BadRequestException('This Post0 channel is disabled.');

          const providerSettings = {
            ...input.settings,
            __type: channel.providerIdentifier,
          } as AllProvidersSettings;
          const content = contentHtml(input.title, input.description);
          const comment = firstCommentValue(
            channel.providerIdentifier,
            input.firstComment
          );

          // Settings first, so a bad request doesn't leave images behind
          const provider = socialIntegrationList.find(
            (item) => item.identifier === channel.providerIdentifier
          )!;
          if (input.type !== 'draft' && provider.dto) {
            const errors = await validate(
              Object.assign(new provider.dto(), providerSettings)
            );
            if (errors.length) {
              throw new BadRequestException({
                message: 'Invalid channel settings.',
                errors: errors.map(({ property, constraints }) => ({
                  property,
                  constraints,
                })),
              });
            }
          }

          const media = [];
          for (const image of input.images) {
            media.push(await this.fileIngestion.ingestImage(org, image));
          }
          const images = media.map(({ id, path }) => ({ id, path }));

          // Same server-side checks as the dashboard and public API: the
          // channel's settings DTO, its media rules and the caption length.
          // Like integrationSchedulePostTool, a Post0 draft can be incomplete
          const [validation] = await this.postsService.validatePosts(org, [
            {
              integration: { id: channel.id },
              settings: providerSettings,
              value: [{ content, image: images }],
            },
          ]);
          if (input.type !== 'draft') {
            if (!validation.valid) {
              throw new BadRequestException(
                `${validation.name}: ${
                  validation.settingsError || 'Please fix your settings'
                }`
              );
            }
            if (validation.errors !== true) {
              throw new BadRequestException(
                `${validation.name}: ${validation.errors}`
              );
            }
            if (validation.tooLong) {
              throw new BadRequestException(
                `${validation.name}: The maximum characters is ${validation.maximumCharacters}`
              );
            }
          }

          return this.submit(
            org,
            request,
            photoResult,
            {
              media: media.map(({ id, path, name }) => ({ id, path, name })),
              // A draft is saved anyway; say now what would block publishing
              ...(validation.errors !== true
                ? { warning: `${validation.name}: ${validation.errors}` }
                : {}),
            },
            {
              date: input.date || new Date().toISOString(),
              type: input.type,
              shortLink: false,
              tags: [],
              posts: [
                {
                  integration: channel,
                  group: makeId(10),
                  settings: providerSettings,
                  value: [
                    {
                      content,
                      id: makeId(10),
                      delay: 0,
                      image: images,
                    },
                    ...comment,
                  ],
                },
              ],
            },
            channel.providerIdentifier,
            input.settings
          );
        },
      }),
      // Shell agents PUT local files here; ChatGPT attaches files instead
      ...(variant === 'public' ? this.publicOnlyTools() : {}),
    };
  }

  private publicOnlyTools() {
    return {
      createPost0UploadUrl: createTool({
        id: 'createPost0UploadUrl',
        description:
          'Get a temporary upload link for a local image or video. PUT the file bytes to uploadUrl with the returned headers (for example: curl -X PUT -H "Content-Type: image/jpeg" --data-binary @slide1.jpg "<uploadUrl>"), then pass fileUrl as download_url to createPost0PhotoPost, createPost0VideoPost or createPost0PinterestPin. The link expires after 3 hours and only accepts a file of exactly the declared type and size.',
        mcp: {
          annotations: {
            title: 'Get Post0 upload link',
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
          },
          _meta: {
            securitySchemes: [
              { type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] },
            ],
          },
        },
        inputSchema: z.object({
          mimeType: z
            .enum(MCP_UPLOAD_MIME_TYPES)
            .describe('image/jpeg, image/png, image/webp or video/mp4.'),
          size: z
            .number()
            .int()
            .positive()
            .describe(
              'Exact file size in bytes (images up to 10 MB, videos up to 1 GB).'
            ),
        }),
        outputSchema: z.object({
          uploadUrl: z.string(),
          method: z.literal('PUT'),
          headers: z.record(z.string()),
          fileUrl: z.string(),
          expiresAt: z.string(),
        }),
        execute: async (input, context) =>
          this.fileIngestion.createUploadUrl(
            organizationId(input, context),
            input.mimeType,
            input.size
          ),
      }),
    };
  }
}
