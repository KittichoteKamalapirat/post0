import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Post0McpToolsService } from './post0-mcp-tools.service';

const input = {
  channelId: 'pin-channel',
  boardId: '123456',
  file: {
    download_url: 'https://example.com/pin.png',
    file_id: 'pin.png',
  },
  title: 'My Pinterest Pin',
  description: 'An image Pin from Post0',
  type: 'draft' as const,
};

async function withPinterestEnabled(run: () => Promise<void>) {
  const previous = {
    PINTEREST_ENABLED: process.env.PINTEREST_ENABLED,
    PINTEREST_CLIENT_ID: process.env.PINTEREST_CLIENT_ID,
    PINTEREST_CLIENT_SECRET: process.env.PINTEREST_CLIENT_SECRET,
  };
  process.env.PINTEREST_ENABLED = 'true';
  process.env.PINTEREST_CLIENT_ID = 'test-id';
  process.env.PINTEREST_CLIENT_SECRET = 'test-secret';
  try {
    await run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('Pinterest MCP image tool creates a draft with the selected board', async () => {
  await withPinterestEnabled(async () => {
    const calls: any[] = [];
    const service = new Post0McpToolsService(
      {
        getIntegrationById: async () => ({
          id: 'pin-channel',
          providerIdentifier: 'pinterest',
          disabled: false,
        }),
      } as any,
      null!,
      {
        createPost: async (...args: any[]) => {
          calls.push(args);
          return [{ postId: 'draft-1', integration: 'pin-channel' }];
        },
      } as any,
      {
        ingestImage: async () => ({
          id: 'image-1',
          path: 'https://media.example.com/pin.png',
          name: 'pin.png',
        }),
      } as any
    );
    const tool = service.tools().createPost0PinterestPin as any;
    const context = {
      mcp: { extra: { authInfo: { id: 'org-1' } } },
      requestContext: new Map(),
    };
    const result = await tool.execute(input, context);
    assert.equal(result.posts[0].postId, 'draft-1');
    assert.equal(result.posts[0].releaseURL, null);
    assert.equal(result.posts[0].state, 'DRAFT');
    assert.equal(calls[0][0], 'org-1');
    assert.equal(calls[0][1].posts[0].settings.board, '123456');
    assert.equal(calls[0][1].posts[0].settings.__type, 'pinterest');
    assert.equal(calls[0][1].posts[0].value[0].image[0].id, 'image-1');
    assert.equal(calls[0][2], 'MCP');
  });
});

test('Pinterest MCP tool requires a numeric board and does not accept video tool routing', async () => {
  const service = new Post0McpToolsService(
    {
      getIntegrationById: async () => ({
        id: 'pin-channel',
        providerIdentifier: 'pinterest',
        disabled: false,
      }),
    } as any,
    null!,
    null!,
    null!
  );
  const tools = service.tools();
  assert.throws(() =>
    tools.createPost0PinterestPin.inputSchema.parse({
      ...input,
      boardId: 'my-board',
    })
  );
  assert.throws(() =>
    tools.createPost0PinterestPin.inputSchema.parse({
      ...input,
      mediaType: 'video',
    })
  );
  const context = {
    mcp: { extra: { authInfo: { id: 'org-1' } } },
    requestContext: new Map(),
  };
  await assert.rejects(
    (tools.createPost0PinterestPin as any).execute(input, context),
    /Pinterest channel not found/
  );
  await assert.rejects(
    (tools.createPost0VideoPost as any).execute(
      { ...input, settings: { board: '123456' } },
      context
    ),
    /Post0 channel not found/
  );
});

test('Pinterest MCP video Pin includes the required cover image', async () => {
  await withPinterestEnabled(async () => {
    const calls: any[] = [];
    const service = new Post0McpToolsService(
      {
        getIntegrationById: async () => ({
          id: 'pin-channel',
          providerIdentifier: 'pinterest',
          disabled: false,
        }),
      } as any,
      null!,
      {
        createPost: async (...args: any[]) => {
          calls.push(args);
          return [{ postId: 'video-1', integration: 'pin-channel' }];
        },
        getPostStatuses: async () => [
          {
            postId: 'video-1',
            channelId: 'pin-channel',
            platform: 'pinterest',
            state: 'PUBLISHED',
            releaseURL: 'https://www.pinterest.com/pin/123/',
            publishedAt: '2026-12-17T04:00:00Z',
            error: null,
          },
        ],
      } as any,
      {
        ingestVideo: async () => ({
          id: 'video-1',
          path: 'https://media.example.com/pin.mp4',
          name: 'pin.mp4',
        }),
        ingestImage: async () => ({
          id: 'cover-1',
          path: 'https://media.example.com/cover.png',
          name: 'cover.png',
        }),
      } as any
    );
    const tool = service.tools().createPost0PinterestPin as any;
    const context = {
      mcp: { extra: { authInfo: { id: 'org-1' } } },
      requestContext: new Map(),
    };
    const result = await tool.execute(
      {
        ...input,
        type: 'now',
        mediaType: 'video',
        file: {
          download_url: 'https://example.com/pin.mp4',
          file_id: 'pin.mp4',
        },
        coverFile: {
          download_url: 'https://example.com/cover.png',
          file_id: 'cover.png',
        },
      },
      context
    );
    assert.equal(result.posts[0].postId, 'video-1');
    assert.equal(
      result.posts[0].releaseURL,
      'https://www.pinterest.com/pin/123/'
    );
    assert.deepEqual(calls[0][1].posts[0].value[0].image, [
      { id: 'video-1', path: 'https://media.example.com/pin.mp4' },
      { id: 'cover-1', path: 'https://media.example.com/cover.png' },
    ]);
  });
});

test('channel inspection returns board names and exact IDs only for enabled Pinterest accounts', async () => {
  await withPinterestEnabled(async () => {
    const channel = {
      id: 'pin-channel', name: 'Test', providerIdentifier: 'pinterest',
      token: 'test-token', disabled: false,
    };
    const service = new Post0McpToolsService(
      { getIntegrationById: async () => channel } as any,
      { getAllRulesDescription: () => ({}), getAllTools: () => ({}) } as any,
      null!, null!
    );
    const tool = service.tools().inspectPost0Channel as any;
    const context = { mcp: { extra: { authInfo: { id: 'org-1' } } }, requestContext: new Map() };
    const boards = [{ id: '987654321012345678', name: 'Recipes' }];
    let calls = 0;
    const previous = global.fetch;
    try {
      global.fetch = async (url) => {
        assert.equal(new URL(String(url)).pathname, '/v5/boards');
        calls++;
        return Response.json({ items: boards });
      };
      const result = await tool.execute({ channelId: channel.id }, context);
      assert.deepEqual(result.boards, boards);
      assert.equal(JSON.stringify(result).includes(channel.token), false);
      channel.disabled = true;
      assert.equal((await tool.execute({ channelId: channel.id }, context)).boards, undefined);
      assert.equal(calls, 1);
    } finally {
      global.fetch = previous;
    }
  });
});
