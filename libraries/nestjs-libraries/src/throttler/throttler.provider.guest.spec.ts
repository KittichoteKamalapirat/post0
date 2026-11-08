import { ThrottlerBehindProxyGuard } from './throttler.provider';

describe('guest request throttling', () => {
  const guard = Object.create(ThrottlerBehindProxyGuard.prototype) as ThrottlerBehindProxyGuard;

  it('uses a separate bucket for each client behind the proxy', async () => {
    const first = await (guard as any).getTracker({
      url: '/auth/guest', ip: '127.0.0.1', headers: { 'x-real-ip': '198.51.100.10' },
    });
    const second = await (guard as any).getTracker({
      url: '/auth/guest', ip: '127.0.0.1', headers: { 'x-real-ip': '198.51.100.11' },
    });

    expect(first).toBe('198.51.100.10_guest');
    expect(second).toBe('198.51.100.11_guest');
  });

  it('shares the bucket for repeat requests from one client', async () => {
    const first = await (guard as any).getTracker({
      url: '/auth/guest', ip: '127.0.0.1', headers: { 'x-real-ip': '198.51.100.10' },
    });
    const second = await (guard as any).getTracker({
      url: '/auth/guest', ip: '127.0.0.2', headers: { 'x-real-ip': '198.51.100.10' },
    });

    expect(first).toBe('198.51.100.10_guest');
    expect(second).toBe(first);
  });

  it('uses the direct connection address when the proxy header is absent', async () => {
    const tracker = await (guard as any).getTracker({
      url: '/auth/guest', ip: '127.0.0.1', headers: {},
    });

    expect(tracker).toBe('127.0.0.1_guest');
  });

  it('keeps the organization bucket for public posts', async () => {
    const tracker = await (guard as any).getTracker({
      url: '/public/v1/posts', ip: '127.0.0.1', org: { id: 'org-1' },
      headers: { 'x-real-ip': '198.51.100.10' },
    });

    expect(tracker).toBe('org-1_posts');
  });
});
