import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PinterestProvider } from './pinterest.provider';
import { IntegrationManager } from '../integration.manager';
import { BadBody, RefreshToken } from '../social.abstract';
import { HttpException } from '@nestjs/common';
import { IntegrationService } from '../../database/prisma/integrations/integration.service';
import { ioRedis } from '../../redis/redis.service';

const withPinterestEnvironment = async (run: () => Promise<void>) => {
  const previous = {
    PINTEREST_ENABLED: process.env.PINTEREST_ENABLED,
    PINTEREST_CLIENT_ID: process.env.PINTEREST_CLIENT_ID,
    PINTEREST_CLIENT_SECRET: process.env.PINTEREST_CLIENT_SECRET,
    PINTEREST_API_ENV: process.env.PINTEREST_API_ENV,
    FRONTEND_URL: process.env.FRONTEND_URL,
  };
  try {
    await run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

test('Pinterest remains hidden and rejects direct OAuth until enabled with credentials', async () => {
  await withPinterestEnvironment(async () => {
    const provider = new PinterestProvider();
    const manager = new IntegrationManager();
    process.env.PINTEREST_ENABLED = 'false';
    process.env.PINTEREST_CLIENT_ID = 'test-id';
    process.env.PINTEREST_CLIENT_SECRET = 'test-secret';
    assert.equal(provider.isConnectable(), false);
    assert.equal(
      (await manager.getAllIntegrations()).social.some(
        (item) => item.identifier === 'pinterest'
      ),
      false
    );
    await assert.rejects(provider.generateAuthUrl(), /not enabled/);

    delete process.env.PINTEREST_ENABLED;
    assert.equal(provider.isConnectable(), true);
    process.env.PINTEREST_ENABLED = 'true';
    delete process.env.PINTEREST_CLIENT_SECRET;
    assert.equal(provider.isConnectable(), false);
    await assert.rejects(provider.generateAuthUrl(), /credentials are missing/);

    process.env.PINTEREST_CLIENT_SECRET = 'test-secret';
    process.env.FRONTEND_URL = 'https://post0.example/';
    assert.equal(provider.isConnectable(), true);
    assert.equal(
      (await manager.getAllIntegrations()).social.some(
        (item) => item.identifier === 'pinterest'
      ),
      true
    );
    const { url } = await provider.generateAuthUrl();
    const parsed = new URL(url);
    assert.equal(
      parsed.searchParams.get('redirect_uri'),
      'https://post0.example/integrations/social/pinterest'
    );
    assert.deepEqual(
      parsed.searchParams.get('scope')?.split(','),
      provider.scopes
    );
    assert.equal(provider.scopes.includes('boards:write'), true);
  });
});

test('Pinterest reports a missing publishing scope without refreshing the token', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        code: 3,
        message:
          "Your token does not have sufficient permissions to perform this operation. Missing: ['boards:write']",
      }),
      { status: 401 }
    )) as typeof fetch;
  try {
    await assert.rejects(
      new PinterestProvider().fetch('https://api.pinterest.com/v5/pins', {
        method: 'POST',
      }),
      (error: unknown) =>
        error instanceof BadBody &&
        /reconnect your Pinterest channel/i.test(error.message)
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest refresh persists the rotated refresh token', async () => {
  await withPinterestEnvironment(async () => {
    process.env.PINTEREST_CLIENT_ID = 'test-id';
    process.env.PINTEREST_CLIENT_SECRET = 'test-secret';
    process.env.FRONTEND_URL = 'https://post0.example';
    process.env.PINTEREST_API_ENV = 'sandbox';
    const previousFetch = globalThis.fetch;
    const requests: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return new Response(
        JSON.stringify(
          requests.length === 1
            ? {
                access_token: 'new-access',
                refresh_token: 'new-refresh',
                expires_in: 3600,
              }
            : {
                id: '123',
                business_name: 'Piiman',
                username: 'tester',
                profile_image: 'avatar',
              }
        ),
        { status: 200 }
      );
    }) as typeof fetch;
    try {
      const result = await new PinterestProvider().refreshToken('old-refresh');
      assert.equal(result.name, 'Piiman');
      assert.equal(result.username, 'tester');
      assert.equal(result.refreshToken, 'new-refresh');
      assert.equal(result.accessToken, 'new-access');
      assert.equal(requests.length, 2);
      assert.deepEqual(requests, [
        'https://api-sandbox.pinterest.com/v5/oauth/token',
        'https://api-sandbox.pinterest.com/v5/user_account',
      ]);
    } finally {
      globalThis.fetch = previousFetch;
    }
  });
});

test('Pinterest uses production API when no environment is selected', async () => {
  await withPinterestEnvironment(async () => {
    delete process.env.PINTEREST_API_ENV;
    const previousFetch = globalThis.fetch;
    const requests: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as typeof fetch;
    try {
      await new PinterestProvider().boards('test-token');
      assert.equal(new URL(requests[0]).host, 'api.pinterest.com');
    } finally {
      globalThis.fetch = previousFetch;
    }
  });
});

test('Pinterest video requires exactly one video and one image cover', async () => {
  const provider = new PinterestProvider();
  assert.match(
    String(await provider.checkValidity([[{ path: 'a.mp4' }]])),
    /cover image/
  );
  assert.match(
    String(
      await provider.checkValidity([[{ path: 'a.mp4' }, { path: 'b.mp4' }]])
    ),
    /cover image/
  );
  assert.equal(
    await provider.checkValidity([[{ path: 'a.mp4' }, { path: 'cover.jpg' }]]),
    true
  );
});

test('Pinterest Sandbox explains its video limitation before publishing', async () => {
  await withPinterestEnvironment(async () => {
    process.env.PINTEREST_API_ENV = 'sandbox';
    assert.match(
      String(
        await new PinterestProvider().checkValidity([[{ path: 'a.mp4' }]])
      ),
      /Sandbox does not support video Pins/
    );
  });
});

test('Pinterest lists boards across bookmarks', async () => {
  const previousFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return new Response(
      JSON.stringify(
        urls.length === 1
          ? { items: [{ id: '1', name: 'First' }], bookmark: 'next-page' }
          : { items: [{ id: '2', name: 'Second' }], bookmark: null }
      ),
      { status: 200 }
    );
  }) as typeof fetch;
  try {
    assert.deepEqual(await new PinterestProvider().boards('token'), [
      { id: '1', name: 'First' },
      { id: '2', name: 'Second' },
    ]);
    assert.equal(new URL(urls[1]).searchParams.get('bookmark'), 'next-page');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest reports OAuth and profile failures', async () => {
  const previousFetch = globalThis.fetch;
  const previousFrontendUrl = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://post0.example';
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: 'Invalid token' }), {
      status: 401,
    })) as typeof fetch;
  try {
    await assert.rejects(
      new PinterestProvider().refreshToken('expired'),
      /Pinterest API error 401: Invalid token/
    );
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify(
          calls === 1
            ? {
                access_token: 'access',
                refresh_token: 'rotated',
                expires_in: 3600,
              }
            : { message: 'Profile unavailable' }
        ),
        { status: calls === 1 ? 200 : 403 }
      );
    }) as typeof fetch;
    await assert.rejects(
      new PinterestProvider().refreshToken('expired'),
      /Pinterest API error 403: Profile unavailable/
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousFrontendUrl;
  }
});

test('Pinterest analytics explains the unsupported Sandbox endpoint', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        code: 3022,
        message: 'This endpoint does not support sandbox requests.',
      }),
      { status: 400 }
    )) as typeof fetch;
  try {
    await assert.rejects(
      new PinterestProvider().analytics('account', 'token', 7),
      /Pinterest analytics are unavailable in Sandbox/
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest analytics failures preserve unavailable and reconnect states through the service', async (t) => {
  const previousFetch = globalThis.fetch;
  const channel = {
    id: 'channel',
    internalId: 'account',
    type: 'social',
    providerIdentifier: 'pinterest',
    token: 'token',
    tokenExpiration: new Date(Date.now() + 3600000),
  };
  const service = Object.assign(Object.create(IntegrationService.prototype), {
    getIntegrationById: async () => channel,
    _integrationManager: {
      getSocialIntegration: () => new PinterestProvider(),
    },
    _refreshIntegrationService: { refresh: t.mock.fn() },
  }) as IntegrationService;
  t.mock.method(ioRedis, 'get', async () => null);
  const cacheWrite = t.mock.method(ioRedis, 'set', async () => 'OK');
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        code: 3022,
        message: 'This endpoint does not support sandbox requests.',
      }),
      { status: 400 }
    )) as typeof fetch;
  try {
    await assert.rejects(
      service.checkAnalytics({ id: 'org' } as any, 'channel', '7'),
      (error: unknown) => {
        assert.ok(error instanceof HttpException);
        assert.equal(error.getStatus(), 422);
        assert.deepEqual(error.getResponse(), {
          code: 'ANALYTICS_UNAVAILABLE',
          message:
            'Pinterest analytics are unavailable in Sandbox. Use a production Pinterest connection to view analytics.',
        });
        return true;
      }
    );
    assert.equal(cacheWrite.mock.callCount(), 0);
    assert.equal(
      (service as any)._refreshIntegrationService.refresh.mock.callCount(),
      0
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          code: 2,
          message: 'Authentication failed.',
        }),
        { status: 401 }
      )) as typeof fetch;
    assert.deepEqual(
      await service.checkAnalytics({ id: 'org' } as any, 'channel', '7'),
      []
    );
    assert.equal(cacheWrite.mock.callCount(), 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest analytics keeps successful production metrics', async () => {
  await withPinterestEnvironment(async () => {
    process.env.PINTEREST_API_ENV = 'production';
    const previousFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      assert.equal(new URL(String(input)).host, 'api.pinterest.com');
      return new Response(
        JSON.stringify({
          all: {
            daily_metrics: [
              {
                date: '2026-11-12',
                metrics: {
                  PIN_CLICK_RATE: 0.2,
                  IMPRESSION: 100,
                  PIN_CLICK: 20,
                  ENGAGEMENT: 25,
                  SAVE: 5,
                },
              },
            ],
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;
    try {
      assert.deepEqual(
        await new PinterestProvider().analytics('account', 'token', 7),
        [
          {
            label: 'Pin click rate',
            data: [{ date: '2026-11-12', total: 0.2 }],
          },
          { label: 'Impressions', data: [{ date: '2026-11-12', total: 100 }] },
          { label: 'Pin Clicks', data: [{ date: '2026-11-12', total: 20 }] },
          { label: 'Engagement', data: [{ date: '2026-11-12', total: 25 }] },
          { label: 'Saves', data: [{ date: '2026-11-12', total: 5 }] },
        ]
      );
    } finally {
      globalThis.fetch = previousFetch;
    }
  });
});

test('Pinterest board creation is dashboard-only', () => {
  const provider = new PinterestProvider();
  const manager = new IntegrationManager();
  assert.equal(manager.isDashboardCallable(provider, 'createBoard'), true);
  assert.equal(
    manager
      .getAllTools()
      .pinterest.some((tool) => tool.methodName === 'createBoard'),
    false
  );
});

test('Pinterest creates a public board once and returns only its option fields', async () => {
  await withPinterestEnvironment(async () => {
    const previousFetch = globalThis.fetch;
    try {
      for (const environment of ['production', 'sandbox']) {
        process.env.PINTEREST_API_ENV = environment;
        const requests: Array<{ url: string; options?: RequestInit }> = [];
        globalThis.fetch = (async (url, options) => {
          requests.push({ url: String(url), options });
          return new Response(
            JSON.stringify({
              id: '123',
              name: 'Recipes',
              privacy: 'PUBLIC',
              owner: { username: 'tester' },
            }),
            { status: 201 }
          );
        }) as typeof fetch;
        assert.deepEqual(
          await new PinterestProvider().createBoard('test-token', {
            name: '  Recipes  ',
          }),
          { id: '123', name: 'Recipes' }
        );
        assert.equal(requests.length, 1);
        assert.equal(
          requests[0].url,
          `https://${
            environment === 'sandbox' ? 'api-sandbox' : 'api'
          }.pinterest.com/v5/boards`
        );
        assert.equal(requests[0].options?.method, 'POST');
        assert.deepEqual(requests[0].options?.headers, {
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        });
        assert.deepEqual(JSON.parse(String(requests[0].options?.body)), {
          name: 'Recipes',
          privacy: 'PUBLIC',
        });
      }
    } finally {
      globalThis.fetch = previousFetch;
    }
  });
});

test('Pinterest rejects invalid board names before any write', async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new Error('must not call');
  }) as typeof fetch;
  try {
    for (const input of [
      undefined,
      null,
      {},
      { name: '' },
      { name: ' \t ' },
      { name: 123 },
      'Recipes',
    ]) {
      assert.deepEqual(
        await new PinterestProvider().createBoard('token', input),
        { error: 'invalid-name' }
      );
    }
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest board failures never retry or expose upstream messages', async () => {
  const previousFetch = globalThis.fetch;
  try {
    for (const status of [400, 403, 429, 500]) {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        return new Response(
          JSON.stringify({ message: 'sensitive upstream details' }),
          { status }
        );
      }) as typeof fetch;
      assert.deepEqual(
        await new PinterestProvider().createBoard('token', { name: 'Recipes' }),
        {
          error: status === 403 ? 'authorization' : 'create-failed',
        }
      );
      assert.equal(calls, 1);
    }
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      throw new Error('unknown write outcome');
    }) as typeof fetch;
    assert.deepEqual(
      await new PinterestProvider().createBoard('token', { name: 'Recipes' }),
      { error: 'create-failed' }
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest never returns an unconfirmed board option', async () => {
  const previousFetch = globalThis.fetch;
  try {
    for (const body of [
      { name: 'Recipes' },
      { id: 'not-an-id', name: 'Recipes' },
      { id: '123', name: '' },
    ]) {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify(body), { status: 201 })) as typeof fetch;
      assert.deepEqual(
        await new PinterestProvider().createBoard('token', { name: 'Recipes' }),
        { error: 'create-failed' }
      );
    }
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest asks for a token refresh when boards or board creation get a 401', async () => {
  const previousFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ message: 'expired' }), {
        status: 401,
      });
    }) as typeof fetch;
    await assert.rejects(new PinterestProvider().boards('token'), RefreshToken);
    await assert.rejects(
      new PinterestProvider().createBoard('token', { name: 'Recipes' }),
      RefreshToken
    );
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Pinterest channel updates keep the handle separate from the business name', async () => {
  const previousFetch = globalThis.fetch;
  try {
    for (const business_name of [' Piiman ', ' ', undefined]) {
      globalThis.fetch = async () =>
        Response.json({ id: '123', business_name, username: '0349example' });
      const profile = await new PinterestProvider().channelInformation('token');
      assert.equal(profile.name, business_name?.trim() || '0349example');
      assert.equal(profile.username, '0349example');
    }
  } finally {
    globalThis.fetch = previousFetch;
  }
});
