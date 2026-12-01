import { ThrottlerRealIpGuard } from './throttler.provider';

describe('route-level client address throttling', () => {
  const guard = Object.create(ThrottlerRealIpGuard.prototype) as ThrottlerRealIpGuard;
  const tracker = (req: Record<string, any>): Promise<string> =>
    (guard as any).getTracker(req);

  it('prefers the address the proxy sets over a spoofed x-forwarded-for', async () => {
    const result = await tracker({
      ip: '127.0.0.1',
      headers: {
        'x-real-ip': '198.51.100.10',
        'x-forwarded-for': '203.0.113.99, 198.51.100.10',
      },
    });

    expect(result).toBe('198.51.100.10');
  });

  it('keeps one bucket for a client that rotates x-forwarded-for', async () => {
    const first = await tracker({
      ip: '127.0.0.1',
      headers: { 'x-real-ip': '198.51.100.10', 'x-forwarded-for': '203.0.113.1' },
    });
    const second = await tracker({
      ip: '127.0.0.1',
      headers: { 'x-real-ip': '198.51.100.10', 'x-forwarded-for': '203.0.113.2' },
    });

    expect(second).toBe(first);
  });

  it('falls back to the leftmost x-forwarded-for without x-real-ip', async () => {
    const result = await tracker({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '203.0.113.7, 198.51.100.10' },
    });

    expect(result).toBe('203.0.113.7');
  });

  it('ignores an empty x-real-ip', async () => {
    const result = await tracker({
      ip: '127.0.0.1',
      headers: { 'x-real-ip': '', 'x-forwarded-for': '203.0.113.7' },
    });

    expect(result).toBe('203.0.113.7');
  });

  it('uses the direct connection address when no proxy header is present', async () => {
    const result = await tracker({ ip: '127.0.0.1', headers: {} });

    expect(result).toBe('127.0.0.1');
  });
});
