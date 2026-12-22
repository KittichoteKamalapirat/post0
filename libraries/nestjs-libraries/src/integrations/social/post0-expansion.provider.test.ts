import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FacebookProvider } from './facebook.provider';
import { ThreadsProvider } from './threads.provider';
import { LinkedinProvider } from './linkedin.provider';
import { LinkedinPageProvider } from './linkedin.page.provider';
import { post0CallbackUrl } from './post0-callback-url';
import { socialIntegrationList } from '../integration.manager';
import { POST0_PLATFORM_IDENTIFIERS } from '../post0-platform.policy';

test('web channel list includes Facebook Pages and Threads once each', () => {
  const identifiers = socialIntegrationList.map((provider) => provider.identifier);
  assert.deepEqual(identifiers, [...POST0_PLATFORM_IDENTIFIERS]);
  assert.equal(identifiers.filter((id) => id === 'facebook').length, 1);
  assert.equal(identifiers.filter((id) => id === 'threads').length, 1);
});

test('web channel list offers LinkedIn profiles but not Pages until Page access exists', () => {
  const identifiers = socialIntegrationList.map((provider) => provider.identifier);
  assert.equal(identifiers.filter((id) => id === 'linkedin').length, 1);
  assert.equal(identifiers.includes('linkedin-page' as never), false);
});

test('LinkedIn mention search returns nothing when the member token cannot read organizations', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ status: 403 }), { status: 403 })) as typeof fetch;
  try {
    assert.deepEqual(
      await new LinkedinProvider().mention('member-token', { query: 'acorn' }),
      []
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OAuth scopes are limited to each publishing destination', () => {
  assert.deepEqual(new FacebookProvider().scopes, [
    'pages_show_list',
    'pages_manage_posts',
    'pages_read_engagement',
    'read_insights',
  ]);
  assert.deepEqual(new ThreadsProvider().scopes, [
    'threads_basic',
    'threads_content_publish',
    'threads_manage_replies',
    'threads_manage_insights',
  ]);
  assert.deepEqual(new LinkedinProvider().scopes, [
    'openid',
    'profile',
    'w_member_social',
  ]);
  assert.deepEqual(new LinkedinPageProvider().scopes, [
    'openid',
    'profile',
    'rw_organization_admin',
    'w_organization_social',
  ]);
});

test('authorization URLs use the production callbacks and current Graph version', async () => {
  const previous = {
    FRONTEND_URL: process.env.FRONTEND_URL,
    FACEBOOK_APP_ID: process.env.FACEBOOK_APP_ID,
    THREADS_APP_ID: process.env.THREADS_APP_ID,
    LINKEDIN_PROFILE_CLIENT_ID: process.env.LINKEDIN_PROFILE_CLIENT_ID,
    LINKEDIN_PROFILE_CLIENT_SECRET: process.env.LINKEDIN_PROFILE_CLIENT_SECRET,
    LINKEDIN_PAGE_CLIENT_ID: process.env.LINKEDIN_PAGE_CLIENT_ID,
    LINKEDIN_PAGE_CLIENT_SECRET: process.env.LINKEDIN_PAGE_CLIENT_SECRET,
  };
  try {
    process.env.FRONTEND_URL = 'https://post0.example/';
    process.env.FACEBOOK_APP_ID = 'facebook-test-id';
    process.env.THREADS_APP_ID = 'threads-test-id';
    process.env.LINKEDIN_PROFILE_CLIENT_ID = 'linkedin-profile-test-id';
    process.env.LINKEDIN_PROFILE_CLIENT_SECRET = 'linkedin-profile-test-secret';
    process.env.LINKEDIN_PAGE_CLIENT_ID = 'linkedin-page-test-id';
    process.env.LINKEDIN_PAGE_CLIENT_SECRET = 'linkedin-page-test-secret';

    const cases = [
      [
        new FacebookProvider(),
        'https://www.facebook.com/v26.0/dialog/oauth',
        'facebook',
      ],
      [
        new ThreadsProvider(),
        'https://www.threads.net/oauth/authorize',
        'threads',
      ],
      [
        new LinkedinProvider(),
        'https://www.linkedin.com/oauth/v2/authorization',
        'linkedin',
      ],
      [
        new LinkedinPageProvider(),
        'https://www.linkedin.com/oauth/v2/authorization',
        'linkedin-page',
      ],
    ] as const;

    for (const [provider, originAndPath, callback] of cases) {
      const { url, state } = await provider.generateAuthUrl();
      const parsed = new URL(url);
      assert.equal(`${parsed.origin}${parsed.pathname}`, originAndPath);
      assert.equal(
        parsed.searchParams.get('redirect_uri'),
        `https://post0.example/integrations/social/${callback}`
      );
      assert.equal(parsed.searchParams.get('state'), state);
      if (callback === 'threads') {
        assert.deepEqual(parsed.searchParams.get('scope')?.split(','), [
          'threads_basic',
          'threads_content_publish',
          'threads_manage_replies',
          'threads_manage_insights',
        ]);
      }
      if (callback === 'linkedin' || callback === 'linkedin-page') {
        assert.equal(
          parsed.searchParams.get('client_id'),
          callback === 'linkedin'
            ? 'linkedin-profile-test-id'
            : 'linkedin-page-test-id'
        );
        assert.equal(parsed.searchParams.has('prompt'), false);
      }
    }
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('Threads gives actionable quota and media errors', () => {
  const provider = new ThreadsProvider();
  assert.match(
    provider.handleErrors('threads_publishing_limit exceeded')?.value || '',
    /quota/
  );
  assert.match(
    provider.handleErrors('The media could not be fetched from this URI')
      ?.value || '',
    /media URLs/
  );
});

test('callback builder handles a trailing slash and local Threads HTTPS relay', () => {
  const previous = process.env.FRONTEND_URL;
  try {
    process.env.FRONTEND_URL = 'https://post0.ai/';
    assert.equal(
      post0CallbackUrl('facebook'),
      'https://post0.ai/integrations/social/facebook'
    );
    process.env.FRONTEND_URL = 'http://localhost:4200/';
    assert.equal(
      post0CallbackUrl('threads', true),
      'https://redirectmeto.com/http://localhost:4200/integrations/social/threads'
    );
  } finally {
    if (previous === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previous;
  }
});

test('Threads exchanges an authorization code with a POST body', async () => {
  const provider = new ThreadsProvider() as any;
  const previous = {
    FRONTEND_URL: process.env.FRONTEND_URL,
    THREADS_APP_ID: process.env.THREADS_APP_ID,
    THREADS_APP_SECRET: process.env.THREADS_APP_SECRET,
  };
  const calls: Array<[string, RequestInit | undefined]> = [];
  try {
    process.env.FRONTEND_URL = 'https://post0.example';
    process.env.THREADS_APP_ID = 'app-id';
    process.env.THREADS_APP_SECRET = 'test-secret';
    provider.fetch = async (url: string, options?: RequestInit) => {
      calls.push([url, options]);
      return { json: async () => ({ access_token: 'test-token' }) };
    };
    provider.fetchUserInfo = async () => ({
      id: 'user',
      name: 'Test',
      username: 'test',
      picture: '',
    });
    await provider.authenticate({ code: 'test-code', codeVerifier: '' });

    assert.equal(calls[0][0], 'https://graph.threads.net/oauth/access_token');
    assert.equal(calls[0][1]?.method, 'POST');
    const body = calls[0][1]?.body as URLSearchParams;
    assert.equal(body.get('client_secret'), 'test-secret');
    assert.equal(body.get('code'), 'test-code');
    assert.equal(
      body.get('redirect_uri'),
      'https://post0.example/integrations/social/threads'
    );
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('Threads does not retry an ambiguous publish response', async () => {
  const provider = new ThreadsProvider() as any;
  provider.checkLoaded = async () => true;
  const previousFetch = globalThis.fetch;
  let attempts = 0;
  try {
    globalThis.fetch = async () => {
      attempts++;
      return {
        ok: false,
        status: 500,
        text: async () => 'temporary failure',
      } as Response;
    };
    await assert.rejects(
      provider.publishThread('user', 'token', 'container'),
      /Check the destination before retrying/
    );
    assert.equal(attempts, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Threads reports Meta publish errors without exposing access tokens', async () => {
  const provider = new ThreadsProvider() as any;
  provider.checkLoaded = async () => true;
  const previousFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      ({
        ok: false,
        status: 400,
        text: async () =>
          JSON.stringify({
            error: {
              code: 123,
              message: 'Publish rejected access_token=secret-token',
            },
          }),
      }) as Response;
    await assert.rejects(
      provider.publishThread('user', 'secret-token', 'container'),
      (error: Error) => {
        assert.match(error.message, /code 123.*Publish rejected/);
        assert.doesNotMatch(error.message, /secret-token/);
        assert.match(error.message, /Check the destination before retrying/);
        return true;
      }
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Threads reply permission errors tell the user to reconnect without exposing tokens', async () => {
  const provider = new ThreadsProvider();
  const previousFetch = globalThis.fetch;
  try {
    for (const status of [400, 403]) {
      let attempts = 0;
      globalThis.fetch = async (_url, init) => {
        attempts++;
        assert.equal(
          (init?.body as FormData).get('reply_to_id'),
          'published-parent'
        );
        return new Response(
          JSON.stringify({
            error: {
              type: 'THApiException',
              code: 10,
              message:
                'Application does not have permission for this action access_token=secret-token',
            },
          }),
          { status }
        );
      };
      await assert.rejects(
        provider.comment(
          'user',
          'published-parent',
          undefined,
          'secret-token',
          [
            {
              id: 'closing-reply',
              message: 'Thanks for reading',
              media: [],
              settings: { active_thread_finisher: false, thread_finisher: '' },
            },
          ],
          {} as Parameters<ThreadsProvider['comment']>[5]
        ),
        (error: Error) => {
          assert.match(error.message, /Reconnect your Threads channel/);
          assert.match(error.message, /reply access/);
          assert.doesNotMatch(error.message, /secret-token/);
          assert.equal('type' in error && error.type, 'bad_body');
          return true;
        }
      );
      assert.equal(attempts, 1);
    }
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Threads permission error handling leaves unrelated or malformed responses alone', () => {
  const provider = new ThreadsProvider();
  assert.equal(provider.handleErrors('not JSON'), undefined);
  assert.equal(
    provider.handleErrors(
      JSON.stringify({ error: { code: 100, message: 'Invalid parameter' } })
    ),
    undefined
  );
});
