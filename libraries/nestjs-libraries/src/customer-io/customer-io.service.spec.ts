import { CustomerIoService } from './customer-io.service';

describe('CustomerIoService', () => {
  const env = process.env;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env = {
      ...env,
      CUSTOMERIO_SITE_ID: 'site',
      CUSTOMERIO_API_KEY: 'key',
    };
    fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    process.env = env;
  });

  it('identifies the person, then records the event', async () => {
    await CustomerIoService.track(
      {
        id: 'user-1',
        email: 'a@example.com',
        createdAt: new Date('2026-12-20T00:00:00Z'),
      },
      'signed_up',
      { source: 'ios' },
      { signup_source: 'ios' }
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [identifyUrl, identify] = fetchMock.mock.calls[0];
    expect(identifyUrl).toBe(
      'https://track.customer.io/api/v1/customers/user-1'
    );
    expect(identify.method).toBe('PUT');
    expect(identify.headers.Authorization).toBe(
      `Basic ${Buffer.from('site:key').toString('base64')}`
    );
    expect(JSON.parse(identify.body)).toEqual({
      email: 'a@example.com',
      created_at: 1797724800,
      signup_source: 'ios',
    });
    const [eventUrl, event] = fetchMock.mock.calls[1];
    expect(eventUrl).toBe(
      'https://track.customer.io/api/v1/customers/user-1/events'
    );
    expect(JSON.parse(event.body)).toEqual({
      name: 'signed_up',
      data: { source: 'ios' },
    });
  });

  it('leaves created_at alone when it is not known', async () => {
    await CustomerIoService.track(
      { id: 'user-1', email: 'a@example.com' },
      'channel_connected'
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: 'a@example.com',
    });
  });

  it('uses the EU host for an EU workspace', async () => {
    process.env.CUSTOMERIO_REGION = 'eu';
    await CustomerIoService.track(
      { id: 'user-1', email: 'a@example.com' },
      'post_scheduled'
    );
    expect(fetchMock.mock.calls[0][0]).toMatch(/^https:\/\/track-eu\./);
  });

  it.each([
    ['a guest', { id: 'g', email: 'a@example.com', post0Guest: true }],
    ['a placeholder email', { id: 'g', email: 'guest-x@guest.post0.invalid' }],
    ['no email', { id: 'u', email: '' }],
  ])('skips %s', async (_, user) => {
    await CustomerIoService.track(user, 'post_scheduled');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does nothing without keys', async () => {
    delete process.env.CUSTOMERIO_API_KEY;
    await CustomerIoService.track(
      { id: 'user-1', email: 'a@example.com' },
      'signed_up'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never rejects when Customer.io is down', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(
      CustomerIoService.track(
        { id: 'user-1', email: 'a@example.com' },
        'signed_up'
      )
    ).resolves.toBeUndefined();
  });
});
