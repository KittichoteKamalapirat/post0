import { AutopostService } from './autopost.service';
import { IntegrationService } from '../integrations/integration.service';
import { getSsrfSafeAxios } from '../../../dtos/webhooks/ssrf.safe.dispatcher';

jest.mock('../../../dtos/webhooks/ssrf.safe.dispatcher', () => ({
  getSsrfSafeAxios: jest.fn(),
}));
jest.mock('../../../dtos/webhooks/webhook.url.validator', () => ({
  isSafePublicHttpsUrl: jest.fn().mockResolvedValue(true),
}));

it('creates a draft for the selected channel only and skips the same article on the next poll', async () => {
  const article = 'https://example.org/article';
  const rule = {
    active: true,
    content: 'Read this',
    organizationId: 'org',
    lastUrl: '',
    integrations: JSON.stringify([{ id: 'one' }]),
    url: 'https://example.org/feed',
  };
  const get = jest.fn().mockResolvedValue({
    status: 200,
    data:
      '<rss version="2.0"><channel><item><link>' +
      article +
      '</link><pubDate>Mon, 05 Jan 2026 00:00:00 GMT</pubDate></item></channel></rss>',
  });
  get.mockResolvedValueOnce({ status: 301, headers: { location: '/feed/' } });
  (getSsrfSafeAxios as jest.Mock).mockReturnValue({ get });
  const createPost = jest.fn();
  const service = new AutopostService(
    {
      getAutopost: async () => rule,
      updateUrl: async (_id: string, url: string) => {
        rule.lastUrl = url;
      },
    } as any,
    {} as any,
    {
      getIntegrationsList: async () =>
        ['one', 'two'].map((id) => ({
          id,
          organizationId: 'org',
          providerIdentifier: 'threads',
        })),
    } as any,
    { createPost, findFreeDateTime: async () => '2026-01-06T10:00:00' } as any
  );
  await service.startAutopost('feed');
  expect(get).toHaveBeenCalledWith(
    'https://example.org/feed/',
    expect.objectContaining({ maxRedirects: 0 })
  );
  expect(rule.lastUrl).toBe(article);
  await service.startAutopost('feed');
  expect(createPost).toHaveBeenCalledTimes(1);
  expect(createPost).toHaveBeenCalledWith(
    'org',
    expect.objectContaining({
      type: 'draft',
      posts: [
        expect.objectContaining({
          integration: { id: 'one' },
          value: [
            expect.objectContaining({ content: 'Read this\n\n' + article }),
          ],
        }),
      ],
    }),
    'AUTOPOST'
  );
  get.mockResolvedValue({
    status: 200,
    data: '<rss version="2.0"><channel/></rss>',
  });
  expect(await service.loadXML(rule.url)).toEqual({ success: false });
});

it('rechecks paused rules and disconnected channels before running queued actions', async () => {
  const reply = jest.fn().mockResolvedValue(true);
  const rule = {
    activated: false,
    integration: { providerIdentifier: 'threads', disabled: false },
    plugFunction: 'reply',
    data: '[{"name":"likesAmount","value":"20"}]',
  };
  const service = Object.assign(Object.create(IntegrationService.prototype), {
    _integrationRepository: { getPlug: async () => rule },
    _integrationManager: { getSocialIntegration: () => ({ reply }) },
  });
  const job = { plugId: 'rule', postId: 'post' };
  expect(await service.processPlugs(job)).toBe(true);
  rule.activated = true;
  rule.integration.disabled = true;
  expect(await service.processPlugs(job)).toBe(true);
  expect(reply).not.toHaveBeenCalled();
  rule.integration.disabled = false;
  expect(await service.processPlugs(job)).toBe(true);
  expect(reply).toHaveBeenCalledWith(rule.integration, 'post', {
    likesAmount: '20',
  });
});
