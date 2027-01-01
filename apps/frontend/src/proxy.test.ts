import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxy } from './proxy';
import { internalFetch } from '@post0/helpers/utils/internal.fetch';

vi.mock('@post0/helpers/utils/internal.fetch', () => ({
  internalFetch: vi.fn(),
}));

function request(path: string, signedIn = true) {
  const req = new NextRequest('https://dev.post0.ai' + path);
  if (signedIn) req.cookies.set('auth', 'dummy');
  return proxy(req);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe('Marketing and login routing', () => {
  it.each([true, false])(
    'serves the landing page when signedIn=%s',
    async (signedIn) => {
      const response = await request('/?utm_source=test', signedIn);
      expect(response.headers.get('location')).toBeNull();
      expect(response.headers.get('x-middleware-next')).toBe('1');
    }
  );

  it('lands in the calendar after login', async () => {
    vi.stubEnv('IS_GENERAL', 'true');
    vi.mocked(internalFetch).mockResolvedValue(Response.json({ id: 'user' }));
    const response = await request('/auth/login');
    expect(response.headers.get('location')).toBe(
      'https://dev.post0.ai/launches'
    );
  });

  it('still lets guests sign in', async () => {
    vi.mocked(internalFetch).mockResolvedValue(
      Response.json({ post0Guest: true })
    );
    const response = await request('/auth/login');
    expect(response.headers.get('location')).toBeNull();
  });

  it('does not take a word in the text of a post for a login provider', async () => {
    const response = await proxy(
      new NextRequest(
        'https://post0.example/launches?newPost=true&text=google%20settings'
      )
    );
    expect(response.headers.get('location')).toContain('/auth?newPost=true');
    expect(response.headers.get('location')).not.toContain('provider=');
  });

  it('still processes workspace invitations', async () => {
    vi.stubEnv('IS_GENERAL', 'true');
    vi.mocked(internalFetch).mockResolvedValue(
      Response.json({ id: 'workspace' })
    );
    const response = await request('/?org=invite');
    expect(response.cookies.get('showorg')?.value).toBe('workspace');
    expect(response.headers.get('location')).toBe(
      'https://dev.post0.ai/launches?added=true'
    );
  });
});

describe('Expired workspace invitations', () => {
  it('does not report an addition when the invite joins nothing', async () => {
    vi.stubEnv('IS_GENERAL', 'true');
    vi.mocked(internalFetch).mockResolvedValue(Response.json({}));
    const response = await request('/?org=expired');
    expect(response.cookies.get('showorg')).toBeUndefined();
    expect(response.headers.get('location')).toBe(
      'https://dev.post0.ai/launches'
    );
  });
});

describe('Workspace invitations when signed out', () => {
  it('sends a signed-out invitee to sign up with the invite', async () => {
    const response = await request('/?org=invite', false);
    expect(response.headers.get('location')).toBe(
      'https://dev.post0.ai/auth?org=invite'
    );
  });

  it('keeps the invite in a cookie on the sign-up page', async () => {
    const response = await request('/auth?org=invite', false);
    expect(response.cookies.get('org')?.value).toBe('invite');
    expect(response.headers.get('location')).toBe('https://dev.post0.ai/auth');
  });

  it('keeps the invite on the sign-in page too', async () => {
    const response = await request('/auth/login?org=invite', false);
    expect(response.cookies.get('org')?.value).toBe('invite');
    expect(response.headers.get('location')).toBe(
      'https://dev.post0.ai/auth/login'
    );
  });
});

describe('Agent discovery', () => {
  it('links agents to the discovery documents from the homepage', async () => {
    const response = await request('/', false);
    expect(response.headers.get('link')).toContain('rel="api-catalog"');
    expect(response.headers.get('link')).toContain('rel="ai-catalog"');
    expect(response.headers.get('vary')).toContain('Accept');
  });

  it('serves the homepage as Markdown when asked for it', async () => {
    const req = new NextRequest('https://dev.post0.ai/', {
      headers: { accept: 'text/markdown' },
    });
    const response = await proxy(req);
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://dev.post0.ai/.well-known/agent-markdown'
    );
  });

  it.each([
    ['/blog', 'https://dev.post0.ai/.well-known/agent-markdown/blog'],
    [
      '/blog/some-post',
      'https://dev.post0.ai/.well-known/agent-markdown/blog/some-post',
    ],
  ])('serves %s as Markdown when asked for it', async (path, target) => {
    const req = new NextRequest('https://dev.post0.ai' + path, {
      headers: { accept: 'text/markdown' },
    });
    const response = await proxy(req);
    expect(response.headers.get('x-middleware-rewrite')).toBe(target);
  });

  it('serves the blog as HTML by default', async () => {
    const response = await request('/blog', false);
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it.each([
    '/.well-known/api-catalog',
    '/.well-known/ai-catalog.json',
    '/.well-known/agent-skills/index.json',
    '/.well-known/search',
    '/mcp/server-card',
    '/mcp/claude',
    '/schedule/tiktok',
  ])('keeps %s public', async (path) => {
    const response = await request(path, false);
    expect(response.headers.get('location')).toBeNull();
  });
});

describe('AI search switch', () => {
  it.each(['', 'false'])(
    'answers 404 for the page when the switch is "%s"',
    async (value) => {
      vi.stubEnv('POST0_SEO_ENABLED', value);
      const response = await request('/seo');
      expect(response.status).toBe(404);
    }
  );

  it('serves the page when the switch is on', async () => {
    vi.stubEnv('POST0_SEO_ENABLED', 'true');
    const response = await request('/seo');
    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-next')).toBe('1');
    // with no list there is nothing to ask
    expect(internalFetch).not.toHaveBeenCalled();
  });

  describe('held to a list of workspaces', () => {
    const answer = (
      self: (url: string, options?: RequestInit) => Promise<Response>,
      list = 'ours'
    ) => {
      vi.stubEnv('POST0_SEO_ENABLED', 'true');
      vi.stubEnv('POST0_SEO_ORGS', list);
      vi.mocked(internalFetch).mockImplementation(self);
    };

    // a list that is set holds the page to the backend's answer, whatever it says
    it.each(['', '   ', ' , ', '""', 'garbage', 'ours', ' first , ours ,'])(
      'asks the backend about the workspace with the list %j',
      async (list) => {
        answer(async () => Response.json({ seoEnabled: false }), list);

        expect((await request('/seo')).status).toBe(404);
        // not /user/self, which looks the plan up on every call
        expect(internalFetch).toHaveBeenCalledWith('/user/seo', {
          cache: 'no-store',
          signal: expect.any(AbortSignal),
        });
      }
    );

    it('serves the page to a workspace that has it', async () => {
      answer(async () => Response.json({ seoEnabled: true }));
      const response = await request('/seo');
      expect(response.status).toBe(200);
      expect(response.headers.get('x-middleware-next')).toBe('1');
    });

    it.each([
      ['is not on the list', async () => Response.json({ seoEnabled: false })],
      ['cannot be told', async () => new Response(null, { status: 401 })],
      [
        'cannot be asked',
        async (): Promise<Response> => {
          throw new Error('down');
        },
      ],
    ])('answers 404 when the workspace %s', async (_, self) => {
      answer(self);
      const response = await request('/seo');
      expect(response.status).toBe(404);
    });

    it('answers 404 rather than wait for a backend that does not answer', async () => {
      const after = AbortSignal.timeout.bind(AbortSignal);
      const limit = vi
        .spyOn(AbortSignal, 'timeout')
        .mockImplementation(() => after(10));
      // answers nothing, until the proxy gives up on it
      answer(
        (_, options) =>
          new Promise((_resolve, reject) =>
            options?.signal?.addEventListener('abort', () =>
              reject(options.signal!.reason)
            )
          )
      );

      expect((await request('/seo')).status).toBe(404);
      expect(limit).toHaveBeenCalledWith(3000);
      limit.mockRestore();
    });

    it('asks about the account an admin is viewing', async () => {
      answer(async () => Response.json({ seoEnabled: true }));
      const req = new NextRequest('https://dev.post0.ai/seo');
      req.cookies.set('auth', 'dummy');
      req.cookies.set('impersonate', 'viewed');
      await proxy(req);
      expect(internalFetch).toHaveBeenCalledWith('/user/seo', {
        cache: 'no-store',
        signal: expect.any(AbortSignal),
        headers: { impersonate: 'viewed' },
      });
    });
  });

  it('sends a signed out visitor to log in as for any app page', async () => {
    vi.stubEnv('POST0_SEO_ENABLED', 'false');
    const response = await request('/seo', false);
    expect(response.headers.get('location')).toBe('https://dev.post0.ai/auth');
  });
});

describe('The launch site on its own address', () => {
  const at = (address: string) => {
    vi.stubEnv('POST0_LAUNCHPAD_URL', 'https://launch.test');
    const url = new URL(address);
    return proxy(new NextRequest(url, { headers: { host: url.host } }));
  };
  const location = (response: Response) => response.headers.get('location');
  const rewrite = (response: Response) =>
    response.headers.get('x-middleware-rewrite');

  it('has its pages at the root, and none of the app', async () => {
    for (const [path, page] of [
      ['/?week=2031-01-06', '/launchpad?week=2031-01-06'],
      ['/new', '/launchpad/new'],
      ['/tidemark', '/launchpad/tidemark'],
      ['/auth/login', '/launchpad/auth/login'],
      ['/launches', '/launchpad/launches'],
      ['/auth/forgot/a.b', '/launchpad/auth/forgot/a.b'],
      ['/post0/badge.svg', '/launchpad/post0/badge.svg'],
    ]) {
      expect(rewrite(await at(`https://launch.test${path}`))).toBe(
        `https://launch.test${page}`
      );
    }
    for (const [path, icon] of [
      ['/favicon.png', 'favicon.png'],
      ['/apple-touch-icon.png', 'icon.png'],
    ]) {
      expect(rewrite(await at(`https://launch.test${path}`))).toBe(
        `https://launch.test/post0/launchpad/${icon}`
      );
      const ours = await at(`https://post0.test${path}`);
      expect(rewrite(ours) || '').not.toContain('launchpad');
      expect(location(ours)).toBeNull();
    }
    const file = await at('https://launch.test/icons/platforms/x.png');
    expect(rewrite(file)).toBeNull();
    expect(location(file)).toBeNull();
  });

  it('is in search on production only', async () => {
    for (const [app, robots] of [
      ['https://post0.ai', null],
      ['https://dev.post0.ai', 'noindex'],
    ]) {
      vi.stubEnv('FRONTEND_URL', app);
      const page = await at('https://launch.test/tidemark');
      expect(page.headers.get('x-robots-tag')).toBe(robots);
    }
  });

  it('shows AI apps how to sign in to its MCP URL', async () => {
    for (const path of [
      '/.well-known/oauth-protected-resource/api/mcp-launchcoco',
      '/.well-known/oauth-authorization-server/api/mcp-launchcoco',
      '/.well-known/openai-apps-challenge',
    ]) {
      const file = await at(`https://launch.test${path}`);
      expect(rewrite(file)).toBeNull();
      expect(location(file)).toBeNull();
    }
    // Post0's own stay on its address
    expect(
      rewrite(
        await at(
          'https://launch.test/.well-known/oauth-protected-resource/api/mcp-oauth-dynamic'
        )
      )
    ).toContain('/launchpad/');
  });

  it('leaves only the sign-in page on the address of the app', async () => {
    for (const [path, page] of [
      ['/launchpad', ''],
      ['/launchpad/tidemark?a=b', '/tidemark?a=b'],
      ['/launchpad//evil.test', '//evil.test'],
    ]) {
      expect(new URL(location(await at(`https://dev.post0.ai${path}`))!)).toEqual(
        new URL(`https://launch.test${page}`)
      );
    }
    const signIn = await at('https://dev.post0.ai/launchpad/signin?state=a');
    expect(location(signIn)).toBeNull();
    expect(rewrite(signIn)).toBeNull();
    expect(location(await at('https://dev.post0.ai/'))).toBeNull();
  });

  it('is off without a full address, and the app goes on', async () => {
    for (const value of ['', 'launch.test', 'launch.test:443']) {
      vi.stubEnv('POST0_LAUNCHPAD_URL', value);
      for (const path of ['/', '/launchpad']) {
        const response = await request(path, false);
        expect(location(response)).toBeNull();
        expect(rewrite(response)).toBeNull();
      }
    }
  });
});
