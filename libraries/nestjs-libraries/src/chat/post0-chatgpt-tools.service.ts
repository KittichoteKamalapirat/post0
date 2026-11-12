import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { validate } from 'class-validator';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import {
  IntegrationManager,
  socialIntegrationList,
} from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { getValidationSchemas } from '@gitroom/nestjs-libraries/chat/validation.schemas.helper';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { isPost0McpPlatform } from '@gitroom/nestjs-libraries/integrations/post0-platform.policy';
import { OpenAiFileIngestionService } from '@gitroom/nestjs-libraries/chat/openai-file-ingestion.service';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { AllProvidersSettings } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/all.providers.settings';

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
      .describe('Public HTTPS link to the MP4 video file (max 1 GB).'),
    file_id: z
      .string()
      .describe('Any short label for the video, for example its file name.'),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  })
  .strict();

/**
 * chatgpt: the reviewed ChatGPT app surface (keep its schema stable).
 * public: the same tools for every other MCP client.
 */
export type Post0ToolsVariant = 'chatgpt' | 'public';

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

@Injectable()
export class Post0ChatGptToolsService {
  constructor(
    private readonly integrationService: IntegrationService,
    private readonly integrationManager: IntegrationManager,
    private readonly postsService: PostsService,
    private readonly fileIngestion: OpenAiFileIngestionService
  ) {}

  tools(variant: Post0ToolsVariant = 'chatgpt') {
    const fileSchema =
      variant === 'chatgpt'
        ? openAiFileParameterSchema
        : publicFileParameterSchema;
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
          'List the Instagram, TikTok, and YouTube channels connected to the user’s Post0 account.',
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
                isPost0McpPlatform(channel.providerIdentifier)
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
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          const channel = await this.integrationService.getIntegrationById(
            org,
            input.channelId
          );
          if (!channel || !isPost0McpPlatform(channel.providerIdentifier))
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
            settings: schemas || 'No additional settings required',
            tools:
              this.integrationManager.getAllTools()[provider.identifier] || [],
          };
        },
      }),
      createPost0VideoPost: createTool({
        id: 'createPost0VideoPost',
        description:
          'Create a Post0 video draft, scheduled post, or immediate post for one connected Instagram, TikTok, or YouTube channel. Inspect the channel first and provide its required settings.',
        mcp: {
          annotations: {
            title: 'Create Post0 video post',
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: true,
          },
          _meta: {
            'openai/fileParams': ['file'],
            securitySchemes: [
              { type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] },
            ],
          },
        },
        inputSchema: z.object({
          channelId: z.string(),
          file: fileSchema,
          title: z.string().min(2).max(100),
          description: z.string().default(''),
          type: z.enum(['draft', 'schedule', 'now']).default('draft'),
          date: z.string().datetime().optional(),
          settings: settingsSchema,
        }),
        outputSchema: z.object({
          posts: z.array(
            z.object({ postId: z.string(), integration: z.string() })
          ),
          media: z.object({
            id: z.string(),
            path: z.string(),
            name: z.string(),
          }),
        }),
        execute: async (input, context) => {
          const org = organizationId(input, context);
          if (input.type === 'schedule' && !input.date)
            throw new BadRequestException(
              'A UTC date is required for a scheduled post.'
            );
          const channel = await this.integrationService.getIntegrationById(
            org,
            input.channelId
          );
          if (!channel || !isPost0McpPlatform(channel.providerIdentifier))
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

          const media = await this.fileIngestion.ingestVideo(org, input.file);
          const posts = await this.postsService.createPost(
            org,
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
                      content: contentHtml(input.title, input.description),
                      id: makeId(10),
                      delay: 0,
                      image: [{ id: media.id, path: media.path }],
                    },
                  ],
                },
              ],
            },
            'MCP'
          );
          return {
            posts,
            media: { id: media.id, path: media.path, name: media.name },
          };
        },
      }),
    };
  }
}
