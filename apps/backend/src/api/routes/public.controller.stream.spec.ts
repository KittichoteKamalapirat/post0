import { PassThrough } from 'stream';
import { PublicController } from './public.controller';

jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
jest.mock('@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator', () => ({
  ...jest.requireActual('@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator'),
  isSafePublicHttpsUrl: async () => true,
}));

describe('GET /public/stream', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, FRONTEND_URL: 'https://post0.ai' };
    delete process.env.STORAGE_PROVIDER;
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  const call = async (url: string) => {
    const controller = new (PublicController as any)();
    const res: any = new PassThrough();
    res.headers = {} as Record<string, string>;
    res.setHeader = (name: string, value: string) => (res.headers[name] = value);
    res.status = jest.fn((code: number) => ((res.code = code), res));
    res.send = jest.fn((body: string) => ((res.sent = body), res));
    res.resume();
    await controller.streamFile({ url }, res, { on: jest.fn() } as any);
    return res;
  };

  it('answers a stored video as video/mp4 whatever the remote server says', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('<script>document.title = 1</script>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    );

    const res = await call('https://post0.ai/uploads/2026/12/27/a.mp4');

    expect(res.headers['Content-Type']).toBe('video/mp4');
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(res.headers['Content-Security-Policy']).toContain('sandbox');
  });

  it.each([
    'https://example.com/marker.html?x=mp4',
    'https://example.com/video.mp4',
    'https://post0.ai.example.com/uploads/a.mp4',
    'https://post0.ai/uploads/a.html',
  ])('refuses %s', async (url) => {
    const fetchMock = jest.spyOn(global, 'fetch');

    const res = await call(url);

    expect(res.code).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
