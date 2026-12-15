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
