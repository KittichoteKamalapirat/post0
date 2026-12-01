import { Post0ChatGptToolsService } from './post0-chatgpt-tools.service';

describe('Post0ChatGptToolsService', () => {
  const tools = new Post0ChatGptToolsService(
    null!,
    null!,
    null!,
    null!
  ).tools();

  it('exposes the profile tool, existing tools, and Pinterest image publishing', () => {
    expect(Object.keys(tools)).toEqual([
      'getPost0Profile',
      'listPost0Channels',
      'inspectPost0Channel',
      'createPost0VideoPost',
      'createPost0PinterestPin',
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

    expect(tool.mcp._meta['openai/fileParams']).toEqual(['file']);
    expect(Object.keys(file.properties)).toEqual([
      'download_url',
      'file_id',
      'mime_type',
      'file_name',
    ]);
    expect(file.required).toEqual(['download_url', 'file_id']);
    expect(file.additionalProperties).toBe(false);
    expect(tool.mcp.annotations.destructiveHint).toBe(true);
  });

  it('gives non-ChatGPT clients the same tools with a described video link', () => {
    const publicTools = new Post0ChatGptToolsService(
      null!,
      null!,
      null!,
      null!
    ).tools('public');
    expect(Object.keys(publicTools)).toEqual(Object.keys(tools));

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

  it('describes every connectable channel to public clients, keeping the reviewed ChatGPT wording', () => {
    const publicTools = new Post0ChatGptToolsService(
      null!,
      null!,
      null!,
      null!
    ).tools('public');

    expect(publicTools.listPost0Channels.description).toMatch(/LinkedIn/);
    expect(publicTools.createPost0VideoPost.description).toMatch(
      /other than Pinterest/
    );
    expect(tools.listPost0Channels.description).toBe(
      'List the Instagram, TikTok, and YouTube channels connected to the user’s Post0 account.'
    );
    expect(tools.createPost0VideoPost.description).toMatch(
      /^Create a Post0 video draft, scheduled post, or immediate post for one connected Instagram, TikTok, or YouTube channel\./
    );
  });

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
        createPost: jest
          .fn()
          .mockResolvedValue([{ postId: 'post-1', integration: 'channel-1' }]),
      };
      const fileIngestion = {
        ingestVideo: jest
          .fn()
          .mockResolvedValue({ id: 'media-1', path: '/v.mp4', name: 'v.mp4' }),
      };
      const tool = new Post0ChatGptToolsService(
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
});
