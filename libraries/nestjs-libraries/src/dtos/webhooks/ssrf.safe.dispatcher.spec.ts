import http from 'node:http';

const mockBlocked = jest.fn((ip: string) => ip === '127.0.0.1');
jest.mock('./webhook.url.validator', () => ({
  isBlockedIp: (ip: string) => mockBlocked(ip),
}));

import { getSsrfSafeAxios, ssrfSafeDispatcher } from './ssrf.safe.dispatcher';

describe('ssrf safe dispatcher with an address written as a number', () => {
  let server: http.Server;
  let url: string;

  beforeAll(async () => {
    server = http.createServer((_req, res) => res.end('inside')).listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    url = `http://127.0.0.1:${(server.address() as any).port}/`;
  });
  afterAll(async () => {
    await ssrfSafeDispatcher.close();
    server.close();
  });
  beforeEach(() => {
    mockBlocked.mockImplementation((ip: string) => ip === '127.0.0.1');
  });

  const viaFetch = () =>
    fetch(url, { dispatcher: ssrfSafeDispatcher } as any).then((r) => r.text());
  const viaAxios = () =>
    getSsrfSafeAxios()
      .get(url)
      .then((r) => r.data);

  it('refuses a blocked address', async () => {
    await expect(viaFetch()).rejects.toMatchObject({
      cause: { message: 'Blocked IP' },
    });
    await expect(viaAxios()).rejects.toThrow('Blocked IP');
  });

  it('still connects to an allowed address', async () => {
    mockBlocked.mockReturnValue(false);
    await expect(viaFetch()).resolves.toBe('inside');
    await expect(viaAxios()).resolves.toBe('inside');
  });
});
