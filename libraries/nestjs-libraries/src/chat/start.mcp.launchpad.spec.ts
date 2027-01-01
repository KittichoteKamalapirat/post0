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

const LAUNCHPAD_RESOURCE = 'https://launch.test/api/mcp-launchcoco';
const SITE_TOOLS = [
  'readProductPage',
  'launchProduct',
  'listWeek',
  'listMyLaunches',
  'removeLaunch',
];
const PRODUCT = {
  id: 'secret-id',
  slug: 'tidemark',
  url: 'https://tidemark.app/',
  name: 'Tidemark',
  tagline: 'Tells surfers the best hour',
  description: 'You pick your beaches once.',
  categories: ['Health'],
  price: 'free',
  offer: null as string | null,
  week: '2031-01-06',
  votes: 3,
};

const env = { ...process.env };
let server: Server;
const launchpad = {
  getWeek: jest.fn(async (week = '2031-01-06') => ({
    week,
    open: week === '2031-01-06',
    thisWeek: '2031-01-06',
    lastWeek: '2030-12-30',
    products: [PRODUCT],
  })),
  getMine: jest.fn(async () => ({
    products: [
      { ...PRODUCT, state: 'live' },
      { ...PRODUCT, id: 'gone', slug: 'gone', state: 'hidden' },
    ],
  })),
  remove: jest.fn(async () => ({ removed: true })),
};

// the backend as far as startMcp knows it. OAuth tokens are named after the
// resource they were issued for
const start = async () => {
  const app = express();
  server = app.listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.NEXT_PUBLIC_BACKEND_URL = base;
  process.env.FRONTEND_URL = 'https://post0.test';

  const none = null as never;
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
      getOrgByApiKey: async (key: string) =>
        key === 'key' ? { id: 'ours', name: 'Ours' } : null,
    },
    OAuthService: {
      getOrgByOAuthToken: async (token: string) => ({
        organization: { id: 'ours', name: 'Ours' },
        resource: {
          pos_launch: LAUNCHPAD_RESOURCE,
          pos_post0: `${base}/mcp-oauth-dynamic`,
        }[token],
        scope: 'mcp:read mcp:write',
      }),
    },
    McpFileUploadService: {},
    Post0McpToolsService: new Post0McpToolsService(
      none, none, none, none, none, none,
      none, none, none, none, none, none,
      launchpad as never
    ),
  };
  await startMcp({
    get: (token: { name: string }) => services[token.name],
    use: (...args: Parameters<typeof app.use>) => app.use(...args),
  } as never);

  const post = (
    path: string,
    token: string | undefined,
    method: string,
    params: object = {}
  ) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
  const call = async (method: string, params: object = {}) => {
    const text = await (
      await post('/mcp-launchcoco', 'pos_launch', method, params)
    ).text();
    return JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text).result;
  };
  return { base, post, call };
};

beforeEach(() => {
  process.env.POST0_LAUNCHPAD_URL = 'https://launch.test';
});
afterEach(async () => {
  jest.clearAllMocks();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  process.env = { ...env };
});

describe('the MCP URL of the launch site', () => {
  it('serves its own tools, each with a title and honest hints', async () => {
    const { call } = await start();
    const { tools } = await call('tools/list');
    expect(tools.map(({ name }: { name: string }) => name)).toEqual(SITE_TOOLS);
    for (const { name, annotations, description } of tools) {
      const reads = !['launchProduct', 'removeLaunch'].includes(name);
      expect(annotations).toMatchObject({
        title: expect.any(String),
        readOnlyHint: reads,
        destructiveHint: !reads,
        openWorldHint: expect.any(Boolean),
      });
      // no tool points at one that is not here
      expect(description).not.toContain('Post0');
    }
  });

  it('keeps its sign-in apart from Post0', async () => {
    const { post } = await start();
    const open = await post('/mcp-launchcoco', undefined, 'tools/list');
    expect(open.status).toBe(401);
    expect(open.headers.get('www-authenticate')).toContain(
      'resource_metadata="https://launch.test/.well-known/oauth-protected-resource/api/mcp-launchcoco"'
    );
    const status = async (path: string, token: string) =>
      (await post(path, token, 'tools/list')).status;
    expect(await status('/mcp-launchcoco', 'pos_post0')).toBe(401);
    expect(await status('/mcp-oauth-dynamic', 'pos_launch')).toBe(401);
    expect(await status('/mcp-oauth-dynamic', 'pos_post0')).toBe(200);
    expect(await status('/mcp-launchcoco', 'key')).toBe(200);
  });

  it('names itself to the consent screen, whatever the client asked for', async () => {
    const { base } = await start();
    const answer = await fetch(
      `${base}/mcp-launchcoco/authorize?client_id=c&state=a%26b&resource=https%3A%2F%2Felse.test`,
      { redirect: 'manual' }
    );
    expect(answer.status).toBe(302);
    const url = new URL(answer.headers.get('location')!);
    expect(url.origin + url.pathname).toBe('https://post0.test/oauth/authorize');
    expect(url.searchParams.get('state')).toBe('a&b');
    expect(url.searchParams.getAll('resource')).toEqual([LAUNCHPAD_RESOURCE]);
  });

  it('lists launches without our own ids', async () => {
    const { call } = await start();
    const use = async (name: string, args = {}) =>
      (await call('tools/call', { name, arguments: args })).structuredContent;

    expect(await use('listWeek', { week: 'last' })).toMatchObject({
      week: '2030-12-30',
      votingOpen: false,
      products: [{ pageUrl: 'https://launch.test/tidemark', votes: 3 }],
    });
    const mine = await use('listMyLaunches');
    expect(mine).toMatchObject({
      workspace: 'Ours',
      launches: [{ launch: 'tidemark', state: 'live' }, { state: 'hidden' }],
    });
    expect(JSON.stringify(mine)).not.toContain('secret-id');
  });

  it('removes only a launch of the workspace that is still on the site', async () => {
    const { call } = await start();
    const remove = (launch: string) =>
      call('tools/call', { name: 'removeLaunch', arguments: { launch } });

    for (const launch of ['somebody-else', 'gone']) {
      expect((await remove(launch)).isError).toBe(true);
    }
    expect(launchpad.remove).not.toHaveBeenCalled();
    expect((await remove('tidemark')).structuredContent).toEqual({
      name: 'Tidemark',
      canLaunchAgain: false,
    });
    expect(launchpad.remove).toHaveBeenCalledWith('ours', 'secret-id');
  });

  it('is not there while the site is off', async () => {
    process.env.POST0_LAUNCHPAD_URL = '';
    const { post } = await start();
    expect((await post('/mcp-launchcoco', 'key', 'tools/list')).status).toBe(
      404
    );
  });
});
