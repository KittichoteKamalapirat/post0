import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PinterestProvider } from './pinterest.provider';
import { IntegrationManager } from '../integration.manager';
import { BadBody } from '../social.abstract';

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
            : { id: '123', username: 'tester', profile_image: 'avatar' }
        ),
        { status: 200 }
      );
    }) as typeof fetch;
    try {
      const result = await new PinterestProvider().refreshToken('old-refresh');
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
