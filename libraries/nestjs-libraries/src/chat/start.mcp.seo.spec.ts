import express from 'express';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { startMcp } from './start.mcp';
import { Post0McpToolsService } from './post0-mcp-tools.service';

// ESM only, and nothing here exits or makes a slug
jest.mock('exit-hook', () => ({
  asyncExitHook: () => () => undefined,
  gracefulExit: () => undefined,
}));
jest.mock('@sindresorhus/slugify', () => ({
  default: (text: string) => text,
}));
jest.mock('@modelcontextprotocol/ext-apps', () => ({
  RESOURCE_MIME_TYPE: 'text/html;profile=mcp-app',
  RESOURCE_URI_META_KEY: 'ui/resourceUri',
  EXTENSION_ID: 'io.modelcontextprotocol/ui',
}));
jest.mock('@post0/nestjs-libraries/chat/mastra.service', () => ({
  MastraService: class MastraService {},
}));
jest.mock('@post0/nestjs-libraries/chat/load.tools.service', () => ({
  LoadToolsService: class LoadToolsService {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/organizations/organization.service',
  () => ({ OrganizationService: class OrganizationService {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/oauth/oauth.service',
  () => ({ OAuthService: class OAuthService {} })
);
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: {
    createStorage: () => ({}),
    clippingEnabled: () => false,
  },
}));
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service',
  () => ({ SubscriptionService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);

const SEO_TOOLS = [
  'checkPost0AiSearch',
  'getPost0AiSearchCheck',
  'getPost0SeoScore',
  'findPost0Keywords',
  'checkPost0GoogleRank',
  'getPost0SeoLookups',
  'checkPost0Site',
  'auditPost0Site',
  'getPost0SiteAudit',
];

const env = { ...process.env };
let server: Server;

// the backend as far as startMcp knows it: its services, and where to mount
const start = async () => {
  const app = express();
  server = app.listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.NEXT_PUBLIC_BACKEND_URL = base;

  const tool = null as never;
  const services: Record<string, unknown> = {
    MastraService: {
      mastra: async () => ({
        getAgent: () => ({
          id: 'post0',
          name: 'post0',
          listTools: async () => ({}),
          getDescription: () => 'Post0',
        }),
      }),
    },
    LoadToolsService: { loadTools: async () => ({}) },
    OrganizationService: {
      // an API key names its workspace here
      getOrgByApiKey: async (key: string) => ({ id: key }),
    },
    OAuthService: {},
    McpFileUploadService: {},
    Post0McpToolsService: new Post0McpToolsService(
      tool,
      tool,
      tool,
      tool,
      tool,
      tool,
      tool,
      tool,
      tool,
      tool,
      tool,
      tool
    ),
  };
  await startMcp({
    get: (token: { name: string }) => services[token.name],
    use: (...args: Parameters<typeof app.use>) => app.use(...args),
  } as never);

  // one JSON-RPC call to the public MCP URL with a workspace's API key
  return async (org: string, method: string, params: object = {}) => {
    const response = await fetch(`${base}/mcp-oauth-dynamic`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${org}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const text = await response.text();
    // the answer comes as one server-sent event or as plain JSON
    return JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text).result;
  };
};

const listed = async (
  call: Awaited<ReturnType<typeof start>>,
  org: string
): Promise<string[]> =>
  (await call(org, 'tools/list')).tools.map(
    (tool: { name: string }) => tool.name
  );

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  process.env = { ...env };
});

describe('the public MCP URL and the list of workspaces', () => {
  beforeEach(() => {
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.POST0_SEO_MCP_ENABLED = 'true';
    delete process.env.POST0_SEO_ORGS;
  });

  it('gives a workspace off the list no SEO tool to see or call', async () => {
    process.env.POST0_SEO_ORGS = 'ours';
    const call = await start();

    const ours = await listed(call, 'ours');
    const theirs = await listed(call, 'theirs');

    expect(ours).toEqual(expect.arrayContaining(SEO_TOOLS));
    // everything else is theirs as before
    expect(theirs).toEqual(ours.filter((name) => !SEO_TOOLS.includes(name)));
    expect(
      await call('theirs', 'tools/call', {
        name: 'getPost0SeoScore',
        arguments: {},
      })
    ).toMatchObject({
      isError: true,
      content: [{ text: 'Unknown tool: getPost0SeoScore' }],
    });
  });

  it.each(['', ' , ', '""'])(
    'gives no workspace the SEO tools with the list %p',
    async (list) => {
      process.env.POST0_SEO_ORGS = list;
      const call = await start();

      expect(await listed(call, 'ours')).not.toContain('getPost0SeoScore');
      expect(await listed(call, 'theirs')).not.toContain('getPost0SeoScore');
    }
  );

  it('gives every workspace the SEO tools with no list', async () => {
    const call = await start();

    expect(await listed(call, 'theirs')).toContain('getPost0SeoScore');
  });

  it('gives no workspace the SEO tools while their switch is off', async () => {
    process.env.POST0_SEO_MCP_ENABLED = 'false';
    process.env.POST0_SEO_ORGS = 'ours';
    const call = await start();

    expect(await listed(call, 'ours')).not.toContain('getPost0SeoScore');
    expect(await listed(call, 'theirs')).not.toContain('getPost0SeoScore');
  });
});

// what the public URL told every assistant before SEO, to the letter
const POSTING_INSTRUCTIONS =
  'Post0 schedules social media posts. For images or videos the user attaches in the chat, call uploadPost0Files with the files if this app can send attached files to tools. Otherwise call uploadWidgetTool, ask the user to drop the same files into the upload box and to say where and when to post, then on their next message use the uploaded paths (from context or uploadWidgetStatusTool) as download_url. Create posts as drafts unless the user asks to schedule or publish.';

const instructions = async (
  call: Awaited<ReturnType<typeof start>>,
  org: string
): Promise<string> =>
  (
    await call(org, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    })
  ).instructions;

describe('what the public MCP URL tells an assistant', () => {
  beforeEach(() => {
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.POST0_SEO_MCP_ENABLED = 'true';
    delete process.env.POST0_SEO_ORGS;
  });

  it('adds what SEO does, what it costs and whose results it reads', async () => {
    const call = await start();

    const told = await instructions(call, 'ours');

    expect(told.startsWith(`${POSTING_INSTRUCTIONS} `)).toBe(true);
    for (const fact of [
      'AI answers',
      'Google',
      'website',
      'SEO credits',
      'free',
      'own Post0 workspace',
    ]) {
      expect(told).toContain(fact);
    }
  });

  it('says nothing new to a workspace that is not served the SEO tools', async () => {
    process.env.POST0_SEO_ORGS = 'ours';
    const call = await start();

    expect(await instructions(call, 'ours')).toContain('SEO credits');
    expect(await instructions(call, 'theirs')).toBe(POSTING_INSTRUCTIONS);
  });

  it.each(['POST0_SEO_ENABLED', 'POST0_SEO_MCP_ENABLED'])(
    'says exactly what it said before while %s is off',
    async (name) => {
      process.env[name] = 'false';
      const call = await start();

      expect(await instructions(call, 'ours')).toBe(POSTING_INSTRUCTIONS);
    }
  );
});
