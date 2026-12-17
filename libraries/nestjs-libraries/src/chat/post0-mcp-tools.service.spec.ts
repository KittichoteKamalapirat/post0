import { PostsRepository } from '../database/prisma/posts/posts.repository';
import { PostsService } from '../database/prisma/posts/posts.service';
import { IntegrationManager } from '../integrations/integration.manager';
import { Post0McpToolsService } from './post0-mcp-tools.service';

describe('Post0McpToolsService', () => {
  const tools = new Post0McpToolsService(null!, null!, null!, null!).tools();

  it('exposes the profile tool, existing tools, photo posts and Pinterest image publishing', () => {
    expect(Object.keys(tools)).toEqual([
      'getPost0Profile',
      'listPost0Channels',
      'inspectPost0Channel',
      'getPost0Posts',
      'createPost0VideoPost',
      'createPost0PinterestPin',
      'createPost0PhotoPost',
    ]);
  });

  it('advertises a standards-compliant authenticated profile tool', () => {
    const tool = tools.getPost0Profile as any;
    const outputSchema = tool.outputSchema['~standard'].jsonSchema.output({
      target: 'draft-07',
    });

    expect(tool.mcp._meta['openai/profile']).toBe(true);
    expect(tool.mcp._meta.securitySchemes).toEqual([
      { type: 'oauth2', scopes: ['mcp:read'] },
    ]);
    expect(tool.mcp.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    });
    expect(outputSchema.required).toEqual(['id']);
    expect(outputSchema.additionalProperties).toBe(false);
  });

  it('declares the current OpenAI file parameter shape', () => {
    const tool = tools.createPost0VideoPost as any;
    const jsonSchema = tool.inputSchema['~standard'].jsonSchema.input({
      target: 'draft-07',
    });
    const file = jsonSchema.properties.file;

    expect(tool.mcp._meta['openai/fileParams']).toEqual(['file', 'coverFile']);
    expect(Object.keys(file.properties)).toEqual([
      'download_url',
      'file_id',
      'mime_type',
      'file_name',
    ]);
    expect(file.required).toEqual(['download_url', 'file_id']);
    expect(file.additionalProperties).toBe(false);
    expect(jsonSchema.properties.coverFile.required).toEqual([
      'download_url',
      'file_id',
    ]);
    expect(tool.mcp.annotations.destructiveHint).toBe(true);
  });

  it('declares the photo post images as an array of OpenAI files', () => {
    const tool = tools.createPost0PhotoPost as any;
    const images = tool.inputSchema['~standard'].jsonSchema.input({
      target: 'draft-07',
    }).properties.images;

    expect(tool.mcp._meta['openai/fileParams']).toEqual(['images']);
    expect(images.type).toBe('array');
    expect(Object.keys(images.items.properties)).toEqual([
      'download_url',
      'file_id',
      'mime_type',
      'file_name',
    ]);
    expect(images.items.required).toEqual(['download_url', 'file_id']);
    expect(images.items.additionalProperties).toBe(false);
  });

  it('gives non-ChatGPT clients the same tools with a described video link', () => {
    const publicTools = new Post0McpToolsService(
      null!,
      null!,
      null!,
      null!
    ).tools('public');
    expect(Object.keys(publicTools)).toEqual([
      ...Object.keys(tools),
      'createPost0UploadUrl',
    ]);

    const file = (publicTools.createPost0VideoPost as any).inputSchema[
      '~standard'
    ].jsonSchema.input({ target: 'draft-07' }).properties.file;
    expect(file.required).toEqual(['download_url', 'file_id']);
    expect(file.additionalProperties).toBe(false);
    expect(file.properties.download_url.description).toMatch(/HTTPS link/);

    // The reviewed ChatGPT schema stays unchanged
    const chatGptFile = (tools.createPost0VideoPost as any).inputSchema[
      '~standard'
    ].jsonSchema.input({ target: 'draft-07' }).properties.file;
    expect(chatGptFile.properties.download_url.description).toBeUndefined();
  });

  it.each(['chatgpt', 'public'] as const)(
    'describes all supported platforms and routes Pins separately for %s',
    (variant) => {
      const client = new Post0McpToolsService(null!, null!, null!, null!).tools(
        variant
      );
      for (const platform of [
        'Instagram',
        'TikTok',
        'YouTube',
        'Facebook Pages',
        'Threads',
        'LinkedIn',
        'X',
        'Pinterest',
      ]) {
        expect(client.listPost0Channels.description).toContain(platform);
      }
      for (const tool of [
        client.createPost0VideoPost,
        client.createPost0PhotoPost,
      ]) {
        expect(tool.description).toContain('use createPost0PinterestPin');
      }
    }
  );

  it('advertises read and write OAuth scopes on the posting tool', () => {
    expect(
      (tools.createPost0VideoPost as any).mcp._meta.securitySchemes
    ).toEqual([{ type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] }]);
    expect(
      (tools.createPost0PinterestPin as any).mcp._meta.securitySchemes
    ).toEqual([{ type: 'oauth2', scopes: ['mcp:read', 'mcp:write'] }]);
  });

  it('requires a numeric board and image file for the Pinterest tool', () => {
    const tool = tools.createPost0PinterestPin as any;
    const input = {
      channelId: 'pinterest-channel',
      boardId: '123456',
      file: {
        download_url: 'https://example.com/pin.png',
        file_id: 'pin.png',
      },
      title: 'My Pin',
    };
    expect(tool.inputSchema.parse(input).boardId).toBe('123456');
    expect(() =>
      tool.inputSchema.parse({ ...input, boardId: 'My board' })
    ).toThrow();
    expect(tool.mcp._meta['openai/fileParams']).toEqual(['file', 'coverFile']);
  });

  it('does not let callers override the verified channel provider', () => {
    const tool = tools.createPost0VideoPost as any;

    expect(() =>
      tool.inputSchema.parse({
        channelId: 'channel',
        file: {
          download_url: 'https://files.openai.com/video.mp4',
          file_id: 'file',
        },
        title: 'Video title',
        settings: { __type: 'linkedin' },
      })
    ).toThrow('settings.__type is managed by Post0');
  });

  describe('createPost0VideoPost execute', () => {
    const context = {
      mcp: { extra: { authInfo: { id: 'org-1' } } },
      requestContext: new Map<string, string>(),
    };
    const file = {
      download_url: 'https://files.openai.com/video.mp4',
      file_id: 'file',
    };
    const setup = (channel: Record<string, unknown> | null) => {
      const integrationService = {
        getIntegrationById: jest.fn().mockResolvedValue(channel),
      };
      const postsService = {
        getMcpReceipt: jest.fn().mockResolvedValue(null),
        getPostStatuses: jest.fn().mockResolvedValue([
          {
            postId: 'post-1',
            channelId: 'channel-1',
            platform: 'youtube',
            state: 'PUBLISHED',
            releaseURL: 'https://www.youtube.com/watch?v=abc',
            publishedAt: '2026-12-17T02:00:00.000Z',
            error: null,
          },
        ]),
        createPost: jest
          .fn()
          .mockResolvedValue([{ postId: 'post-1', integration: 'channel-1' }]),
      };
      const fileIngestion = {
        ingestVideo: jest
          .fn()
          .mockResolvedValue({ id: 'media-1', path: '/v.mp4', name: 'v.mp4' }),
      };
      const tool = new Post0McpToolsService(
        integrationService as any,
        null!,
        postsService as any,
        fileIngestion as any
      ).tools().createPost0VideoPost as any;
      return { tool, postsService, fileIngestion };
    };
    const youtube = {
      id: 'channel-1',
      providerIdentifier: 'youtube',
      disabled: false,
      deletedAt: null,
    };

    const publish = (tool: any, type = 'now', overrides = {}, auth = context) =>
      tool.execute(
        tool.inputSchema.parse({
          channelId: youtube.id,
          file,
          title: 'My video',
          type,
          settings: { type: 'public' },
          ...(type === 'schedule' ? { date: '2032-12-17T02:00:00.000Z' } : {}),
          ...overrides,
        }),
        auth
      );
    const queued = {
      postId: 'post-1',
      channelId: youtube.id,
      platform: 'youtube',
      state: 'QUEUE',
      releaseURL: null,
      error: null,
      publishedAt: null,
    };

    const keyed = { idempotencyKey: 'video-test-1' };

    it('returns the saved ID without polling or requiring a key', async () => {
      const { tool, postsService } = setup(youtube);
      const output = tool.outputSchema.parse(await publish(tool));
      expect(output).toMatchObject({
        posts: [{ ...queued, integration: youtube.id }],
        next: expect.stringContaining('getPost0Posts'),
      });
      expect(postsService.getPostStatuses).not.toHaveBeenCalled();
      expect(postsService.getMcpReceipt).not.toHaveBeenCalled();
      expect(postsService.createPost).toHaveBeenCalledTimes(1);
    });

    it('replays a committed post before upload and rejects changed inputs or deleted posts', async () => {
      const { tool, postsService, fileIngestion } = setup(youtube);
      const first = await publish(tool, 'now', keyed);
      const receipt = postsService.createPost.mock.calls[0][5];
      expect(JSON.stringify(receipt)).not.toContain(file.download_url);
      expect(JSON.stringify(receipt)).not.toContain(keyed.idempotencyKey);
      postsService.getMcpReceipt.mockResolvedValue({
        id: 'post-1',
        mcpReceipt: receipt,
      });
      const second = tool.outputSchema.parse(await publish(tool, 'now', keyed));
      expect(second.media).toEqual(first.media);
      expect(second.posts[0]).toMatchObject({
        postId: first.posts[0].postId,
        state: 'PUBLISHED',
        releaseURL: 'https://www.youtube.com/watch?v=abc',
      });
      expect(second.next).toBeUndefined();
      for (const change of [
        { title: 'Different' },
        { channelId: 'another' },
        { type: 'draft' },
        { file: { ...file, download_url: 'https://example.org/new.mp4' } },
      ]) {
        await expect(
          publish(tool, 'now', { ...keyed, ...change })
        ).rejects.toThrow('different post');
      }
      postsService.getMcpReceipt.mockResolvedValue({
        id: 'post-1',
        mcpReceipt: receipt,
        deletedAt: new Date(),
      });
      await expect(publish(tool, 'now', keyed)).rejects.toThrow('deleted');
      expect(fileIngestion.ingestVideo).toHaveBeenCalledTimes(1);
      expect(postsService.createPost).toHaveBeenCalledTimes(1);
    });

    it('scopes keys by workspace and preserves independent new posts', async () => {
      const { tool, postsService } = setup(youtube);
      await publish(tool, 'now', keyed);
      await publish(tool, 'now', keyed, {
        mcp: { extra: { authInfo: { id: 'org-2' } } },
        requestContext: new Map(),
      });
      await publish(tool, 'now', { idempotencyKey: 'video-test-2' });
      const hashes = postsService.getMcpReceipt.mock.calls.map(
        ([, hash]) => hash
      );
      expect(new Set(hashes).size).toBe(3);
    });

    it('recovers the winner of a concurrent retry without starting a second workflow', async () => {
      const { tool, postsService } = setup(youtube);
      let winner: any;
      postsService.getMcpReceipt.mockImplementation(async () => winner);
      postsService.createPost.mockImplementation(async (...args) => {
        if (winner) throw new Error('unique constraint');
        winner = { id: 'post-1', mcpReceipt: args[5] };
        return [{ postId: 'post-1', integration: youtube.id }];
      });
      const results = await Promise.all([
        publish(tool, 'now', keyed),
        publish(tool, 'now', keyed),
      ]);
      expect(postsService.createPost).toHaveBeenCalledTimes(2);
      expect(results.map((r) => r.posts[0].postId)).toEqual([
        'post-1',
        'post-1',
      ]);
      expect(postsService.getMcpReceipt).toHaveBeenCalledTimes(3);
    });

    it('propagates a failed write when there is no receipt', async () => {
      const { tool, postsService } = setup(youtube);
      postsService.createPost.mockRejectedValueOnce(new Error('write failed'));
      await expect(publish(tool, 'now', keyed)).rejects.toThrow('write failed');
      await expect(publish(tool, 'now', keyed)).resolves.toMatchObject({
        posts: [queued],
      });
    });

    it.each(['draft', 'schedule'])(
      'returns %s without polling',
      async (type) => {
        const { tool, postsService } = setup(youtube);
        const result = await publish(tool, type);
        expect(result.posts[0]).toMatchObject({
          ...queued,
          state: type === 'draft' ? 'DRAFT' : 'QUEUE',
        });
        expect(postsService.getPostStatuses).not.toHaveBeenCalled();
      }
    );

    it('accepts nested YouTube settings such as tags', async () => {
      const { tool, postsService } = setup(youtube);
      await tool.execute(
        {
          channelId: 'channel-1',
          file,
          title: 'My video',
          type: 'now',
          settings: { type: 'public', tags: [{ value: 'a', label: 'a' }] },
        },
        context
      );
      expect(postsService.createPost).toHaveBeenCalledTimes(1);
    });

    it('rejects a deleted channel before downloading anything', async () => {
      const { tool, fileIngestion } = setup({
        ...youtube,
        deletedAt: new Date(),
      });
      await expect(
        tool.execute(
          { channelId: 'channel-1', file, title: 'My video', type: 'now' },
          context
        )
      ).rejects.toThrow('Post0 channel not found.');
      expect(fileIngestion.ingestVideo).not.toHaveBeenCalled();
    });
  });

  describe('public photo posts and uploads', () => {
    const channel = {
      id: 'tt',
      providerIdentifier: 'tiktok',
      disabled: false,
    };
    const context = {
      mcp: { extra: { authInfo: { id: 'org' } } },
      requestContext: new Map(),
    };
    const setup = (validation: Record<string, unknown> = {}) => {
      const integrationService = {
        getIntegrationById: jest.fn().mockResolvedValue(channel),
      };
      const postsService = {
        getPostStatuses: jest.fn(),
        getMcpReceipt: jest.fn(),
        validatePosts: jest.fn().mockResolvedValue([
          {
            valid: true,
            errors: true,
            tooLong: false,
            emptyContent: false,
            ...validation,
          },
        ]),
        createPost: jest
          .fn()
          .mockResolvedValue([{ postId: 'p1', integration: 'tt' }]),
      };
      let n = 0;
      const fileIngestion = {
        ingestImage: jest.fn().mockImplementation(async () => {
          n += 1;
          return { id: `m${n}`, path: `https://media/${n}.jpg`, name: `${n}` };
        }),
        createUploadUrl: jest.fn().mockResolvedValue({ uploadUrl: 'u' }),
      };
      const service = new Post0McpToolsService(
        integrationService as any,
        null!,
        postsService as any,
        fileIngestion as any
      );
      return { service, postsService, fileIngestion };
    };
    const tiktokUpload = {
      content_posting_method: 'UPLOAD',
      duet: false,
      stitch: false,
      comment: false,
      autoAddMusic: 'no',
      brand_content_toggle: false,
      brand_organic_toggle: false,
      disclose: false,
    };
    const images = [1, 2, 3].map((i) => ({
      download_url: `https://example.com/${i}.jpg`,
      file_id: `${i}.jpg`,
    }));

    it('only adds the upload link tool to the public variant', () => {
      const { service } = setup();
      expect(Object.keys(service.tools('chatgpt'))).not.toContain(
        'createPost0UploadUrl'
      );
      expect(Object.keys(service.tools('chatgpt'))).toContain(
        'createPost0PhotoPost'
      );
      expect(Object.keys(service.tools('public'))).toEqual(
        expect.arrayContaining(['createPost0UploadUrl', 'createPost0PhotoPost'])
      );
    });

    it('creates one post with every image in slide order', async () => {
      const { service, postsService } = setup();
      const tool = service.tools('public').createPost0PhotoPost as any;
      const result = await tool.execute(
        tool.inputSchema.parse({
          channelId: 'tt',
          idempotencyKey: 'carousel-1',
          images,
          description: 'Caption',
          type: 'now',
          settings: tiktokUpload,
        }),
        context
      );

      const [, body] = postsService.createPost.mock.calls[0];
      expect(postsService.createPost.mock.calls[0][5].result.media).toEqual(
        result.media
      );
      expect(postsService.getPostStatuses).not.toHaveBeenCalled();
      expect(result.posts[0].note).toContain('TikTok Inbox');
      expect(result.posts[0].releaseURL).toBeNull();
      expect(body.type).toBe('now');
      expect(body.posts[0].settings).toMatchObject({
        __type: 'tiktok',
        content_posting_method: 'UPLOAD',
      });
      expect(body.posts[0].value[0].image.map((i: any) => i.id)).toEqual([
        'm1',
        'm2',
        'm3',
      ]);
      expect(result.media).toHaveLength(3);
    });

    it('preserves the Inbox note without a publish-now hint on scheduled retries', async () => {
      const { service, postsService } = setup();
      const tool = service.tools('public').createPost0PhotoPost as any;
      const input = tool.inputSchema.parse({
        channelId: 'tt',
        idempotencyKey: 'carousel-2',
        images,
        type: 'schedule',
        date: '2032-12-17T02:00:00.000Z',
        settings: tiktokUpload,
      });
      const first = await tool.execute(input, context);
      postsService.getMcpReceipt.mockResolvedValue({
        id: 'p1',
        mcpReceipt: postsService.createPost.mock.calls[0][5],
      });
      postsService.getPostStatuses.mockResolvedValue([
        {
          postId: 'p1',
          channelId: 'tt',
          platform: 'tiktok',
          state: 'QUEUE',
          releaseURL: null,
          error: null,
          publishedAt: null,
        },
      ]);
      expect(first.next).toBeUndefined();
      expect(first.posts[0].note).toContain('TikTok Inbox');
      expect(await tool.execute(input, context)).toEqual(first);
      expect(postsService.createPost).toHaveBeenCalledTimes(1);
    });

    it('refuses a post the channel rules reject', async () => {
      const { service, postsService } = setup({
        errors: 'Images too large',
      });
      const tool = service.tools('public').createPost0PhotoPost as any;
      await expect(
        tool.execute(
          tool.inputSchema.parse({
            channelId: 'tt',
            images,
            type: 'now',
            settings: tiktokUpload,
          }),
          context
        )
      ).rejects.toThrow('Images too large');
      expect(postsService.createPost).not.toHaveBeenCalled();
    });

    it('saves a draft the channel rules reject, with a warning', async () => {
      const { service, postsService } = setup({
        name: 'Amy Jones',
        errors: 'Image 2 is 721x142',
      });
      const tool = service.tools('chatgpt').createPost0PhotoPost as any;
      const result = await tool.execute(
        tool.inputSchema.parse({
          channelId: 'tt',
          images,
          type: 'draft',
          settings: tiktokUpload,
        }),
        context
      );
      expect(postsService.createPost).toHaveBeenCalled();
      expect(result.warning).toBe('Amy Jones: Image 2 is 721x142');
    });

    it('checks the channel settings before downloading any image', async () => {
      const { service, fileIngestion } = setup();
      const tool = service.tools('public').createPost0PhotoPost as any;
      await expect(
        tool.execute(
          tool.inputSchema.parse({
            channelId: 'tt',
            images,
            type: 'now',
            settings: { content_posting_method: 'UPLOAD' },
          }),
          context
        )
      ).rejects.toThrow('Invalid channel settings.');
      expect(fileIngestion.ingestImage).not.toHaveBeenCalled();
    });

    it('caps a carousel at 35 images', () => {
      const { service } = setup();
      const tool = service.tools('public').createPost0PhotoPost as any;
      expect(() =>
        tool.inputSchema.parse({
          channelId: 'tt',
          images: Array.from({ length: 36 }, () => images[0]),
        })
      ).toThrow();
    });

    it('signs an upload for the caller organization', async () => {
      const { service, fileIngestion } = setup();
      const tool = service.tools('public').createPost0UploadUrl as any;
      await tool.execute(
        tool.inputSchema.parse({ mimeType: 'image/jpeg', size: 1000 }),
        context
      );
      expect(fileIngestion.createUploadUrl).toHaveBeenCalledWith(
        'org',
        'image/jpeg',
        1000
      );
      expect(() =>
        tool.inputSchema.parse({ mimeType: 'image/gif', size: 1000 })
      ).toThrow();
    });
  });

  describe('public video posts: first comment and cover', () => {
    const context = {
      mcp: { extra: { authInfo: { id: 'org-1' } } },
      requestContext: new Map<string, string>(),
    };
    const file = {
      download_url: 'https://example.com/video.mp4',
      file_id: 'video.mp4',
    };
    const setup = (providerIdentifier: string) => {
      const integrationService = {
        getIntegrationById: jest.fn().mockResolvedValue({
          id: 'channel-1',
          providerIdentifier,
          disabled: false,
          deletedAt: null,
        }),
      };
      const postsService = {
        getPostStatuses: jest.fn(),
        getMcpReceipt: jest.fn(),
        createPost: jest
          .fn()
          .mockResolvedValue([{ postId: 'post-1', integration: 'channel-1' }]),
      };
      const fileIngestion = {
        ingestVideo: jest.fn().mockResolvedValue({
          id: 'media-1',
          path: 'https://media.example.com/v.mp4',
          name: 'v.mp4',
        }),
        ingestImage: jest.fn().mockResolvedValue({
          id: 'cover-1',
          path: 'https://media.example.com/cover.jpg',
          name: 'cover.jpg',
        }),
      };
      const tool = new Post0McpToolsService(
        integrationService as any,
        null!,
        postsService as any,
        fileIngestion as any
      ).tools('public').createPost0VideoPost as any;
      return { tool, postsService, fileIngestion };
    };

    it('posts a Trial Reel with collaborators, a cover and a first comment', async () => {
      const { tool, postsService } = setup('instagram-standalone');
      await tool.execute(
        tool.inputSchema.parse({
          channelId: 'channel-1',
          file,
          title: 'My video',
          type: 'now',
          settings: {
            post_type: 'post',
            is_trial_reel: true,
            graduation_strategy: 'SS_PERFORMANCE',
            collaborators: [{ label: 'friend' }],
          },
          firstComment: 'Recipe in bio',
          coverFile: {
            download_url: 'https://example.com/cover.jpg',
            file_id: 'cover.jpg',
          },
        }),
        context
      );

      const [, body] = postsService.createPost.mock.calls[0];
      expect(body.posts[0].settings).toMatchObject({
        __type: 'instagram-standalone',
        is_trial_reel: true,
        collaborators: [{ label: 'friend' }],
      });
      expect(body.posts[0].value).toHaveLength(2);
      expect(body.posts[0].value[0].image).toEqual([
        {
          id: 'media-1',
          path: 'https://media.example.com/v.mp4',
          thumbnail: 'https://media.example.com/cover.jpg',
        },
      ]);
      expect(body.posts[0].value[1]).toMatchObject({
        content: '<p>Recipe in bio</p>',
        image: [],
      });
    });

    it('captions with the description alone, keeping the title for YouTube', async () => {
      const { tool, postsService } = setup('youtube');
      await tool.execute(
        tool.inputSchema.parse({
          channelId: 'channel-1',
          file,
          title: 'pm2.5 is coming again',
          description: 'pm2.5 is coming again #tennis',
          type: 'now',
          settings: { type: 'public', selfDeclaredMadeForKids: 'no' },
        }),
        context
      );

      const [, body] = postsService.createPost.mock.calls[0];
      expect(body.posts[0].value[0].content).toBe(
        '<p>pm2.5 is coming again #tennis</p>'
      );
      expect(body.posts[0].settings.title).toBe('pm2.5 is coming again');
    });

    it('captions with the title when the description is empty', async () => {
      const { tool, postsService } = setup('instagram-standalone');
      await tool.execute(
        tool.inputSchema.parse({
          channelId: 'channel-1',
          file,
          title: 'My video',
          type: 'draft',
          settings: { post_type: 'post' },
        }),
        context
      );

      const [, body] = postsService.createPost.mock.calls[0];
      expect(body.posts[0].value[0].content).toBe('<p>My video</p>');
    });

    it('refuses a first comment on a channel that cannot comment, before downloading', async () => {
      const { tool, postsService, fileIngestion } = setup('youtube');
      await expect(
        tool.execute(
          tool.inputSchema.parse({
            channelId: 'channel-1',
            file,
            title: 'My video',
            type: 'now',
            settings: { type: 'public' },
            firstComment: 'Hello',
          }),
          context
        )
      ).rejects.toThrow('This channel does not support a first comment.');
      expect(fileIngestion.ingestVideo).not.toHaveBeenCalled();
      expect(postsService.createPost).not.toHaveBeenCalled();
    });

    it('offers the first comment and cover on the ChatGPT schema too', () => {
      const properties = (tools.createPost0VideoPost as any).inputSchema[
        '~standard'
      ].jsonSchema.input({ target: 'draft-07' }).properties;
      expect(properties.firstComment.maxLength).toBe(2200);
      expect(properties.coverFile.required).toEqual(['download_url', 'file_id']);
    });
  });
});

describe('getPost0Posts', () => {
  const context = {
    mcp: { extra: { authInfo: { id: 'org-1' } } },
    requestContext: new Map(),
  };
  const date = new Date('2026-12-17T04:00:00Z');
  const row = {
    id: 'live',
    integrationId: 'chan',
    integration: { providerIdentifier: 'instagram-standalone' },
    publishDate: date,
    state: 'PUBLISHED',
    releaseId: '42',
    releaseURL: 'https://www.instagram.com/reel/foo/',
  };
  function setup(rows: any[]) {
    const findMany = jest.fn().mockResolvedValue(rows);
    const repository = Object.assign(Object.create(PostsRepository.prototype), {
      _post: { model: { post: { findMany } } },
    });
    const service = Object.assign(Object.create(PostsService.prototype), {
      _postRepository: repository,
      _integrationManager: Object.create(IntegrationManager.prototype),
    });
    const tool = new Post0McpToolsService(null!, null!, service, null!).tools()
      .getPost0Posts as any;
    return { tool, findMany, service };
  }

  it('limits reads to 1–20 IDs and the read scope', () => {
    const { tool } = setup([]);
    for (const postIds of [[], [' '], Array(21).fill('a')]) {
      expect(() => tool.inputSchema.parse({ postIds })).toThrow();
    }
    expect(tool.mcp.annotations.readOnlyHint).toBe(true);
    expect(tool.mcp._meta.securitySchemes[0].scopes).toEqual(['mcp:read']);
  });

  it('rejects mixed workspaces before any link resolution', async () => {
    const { tool, findMany } = setup([row]);
    await expect(
      tool.execute({ postIds: ['live', 'foreign'] }, context)
    ).rejects.toThrow('not found');
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      organizationId: 'org-1',
      id: { in: ['live', 'foreign'] },
      deletedAt: null,
      integration: { organizationId: 'org-1', deletedAt: null },
    });
  });

  it('returns ordered links and curated errors without stale links or internal data', async () => {
    const { tool } = setup([
      row,
      {
        ...row,
        id: 'failed',
        state: 'ERROR',
        error: JSON.stringify({
          cause: { type: 'bad_body', failure: { message: 'Video too long' } },
          secret: 'private',
        }),
      },
      { ...row, id: 'raw', state: 'ERROR', error: 'private' },
      { ...row, id: 'profile', releaseURL: 'https://www.instagram.com/piiman' },
    ]);
    const out = tool.outputSchema.parse(
      await tool.execute(
        {
          postIds: ['failed', 'live', 'raw', 'profile'],
        },
        context
      )
    );
    expect(out.posts).toMatchObject([
      {
        postId: 'failed',
        state: 'ERROR',
        error: 'Video too long',
        publishedAt: null,
        releaseURL: null,
      },
      {
        postId: 'live',
        channelId: 'chan',
        platform: 'instagram-standalone',
        state: 'PUBLISHED',
        publishedAt: date.toISOString(),
        releaseURL: row.releaseURL,
        error: null,
      },
      { postId: 'raw', error: null },
      { postId: 'profile', releaseURLIsProfile: true },
    ]);
    expect(JSON.stringify(out)).not.toContain('private');
  });

  it('hides the TikTok inbox and resolves delayed IDs once per read', async () => {
    const { service, tool } = setup([
      {
        ...row,
        integration: { providerIdentifier: 'tiktok' },
        releaseId: 'missing',
        releaseURL: 'https://www.tiktok.com/messages?lang=en#v_inbox_file~42',
      },
    ]);
    const url = 'https://www.tiktok.com/@creator/video/123';
    service._postRepository.getPostById = jest.fn().mockResolvedValue({
      ...row,
      releaseId: 'missing',
      releaseURL: 'https://www.tiktok.com/messages?lang=en#v_inbox_file~42',
      integration: {
        providerIdentifier: 'tiktok',
        organizationId: 'org-1',
        profile: 'creator',
        token: 'test',
      },
    });
    service._postRepository.updateResolvedRelease = jest.fn();
    const provider = service._integrationManager.getSocialIntegration('tiktok');
    const request = jest
      .spyOn(provider, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ data: { status: 'SEND_TO_USER_INBOX' } })
      )
      .mockResolvedValueOnce(
        Response.json({ data: { publicaly_available_post_id: [123] } })
      );
    const input = { postIds: ['live', 'live'] };
    expect((await tool.execute(input, context)).posts[0]).toMatchObject({
      releaseURL: null,
      publishedAt: null,
      note: expect.stringContaining('Inbox'),
    });
    expect((await tool.execute(input, context)).posts[0].releaseURL).toBe(url);
    expect(request).toHaveBeenCalledTimes(2);
    expect(service._postRepository.updateResolvedRelease).toHaveBeenCalledWith(
      'live',
      'org-1',
      '123',
      url
    );
    request.mockRestore();
  });
});
