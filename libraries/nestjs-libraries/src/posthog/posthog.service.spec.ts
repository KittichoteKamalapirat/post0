import { PostHogService } from './posthog.service';

describe('PostHogService', () => {
  const env = process.env;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env = {
      ...env,
      POSTHOG_KEY: 'phc_test',
      FRONTEND_URL: 'https://dev.post0.ai',
    };
    delete process.env.POSTHOG_HOST;
    fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    process.env = env;
  });

  it('sends the event keyed by the user id', async () => {
    await PostHogService.capture('user-1', 'post_published', {
      provider: 'tiktok',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://us.i.posthog.com/i/v0/e/');
    expect(request.method).toBe('POST');
    const body = JSON.parse(request.body);
    expect(body).toMatchObject({
      api_key: 'phc_test',
      event: 'post_published',
      distinct_id: 'user-1',
      properties: {
        provider: 'tiktok',
        $lib: 'post0-server',
        $geoip_disable: true,
        $host: 'dev.post0.ai',
      },
    });
    expect(typeof body.timestamp).toBe('string');
  });

  it('uses POSTHOG_HOST without a trailing slash', async () => {
    process.env.POSTHOG_HOST = 'https://eu.i.posthog.com/';
    await PostHogService.capture('user-1', 'signed_up');
    expect(fetchMock.mock.calls[0][0]).toBe('https://eu.i.posthog.com/i/v0/e/');
  });

  it('does nothing without a key or a person', async () => {
    await PostHogService.capture(undefined, 'signed_up');
    delete process.env.POSTHOG_KEY;
    await PostHogService.capture('user-1', 'signed_up');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never rejects when PostHog is down or refuses the event', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(
      PostHogService.capture('user-1', 'signed_up')
    ).resolves.toBeUndefined();
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => 'bad',
    });
    await expect(
      PostHogService.capture('user-1', 'signed_up')
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});
