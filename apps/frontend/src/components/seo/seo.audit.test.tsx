import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SeoSiteAudit } from './seo.audit';
import type {
  SeoAudit,
  SeoAuditDetail,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const api = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
// the real translator over the real English file
vi.mock('@post0/react/translation/get.transation.service.client', async () => {
  const { createInstance } = await import('i18next');
  const en = await import(
    '@post0/react/translation/locales/en/translation.json'
  );
  const i18n = createInstance();
  await i18n.init({
    lng: 'en',
    resources: { en: { translation: en.default } },
  });
  const t = (...args: any[]) => (i18n.t as any)(...args);
  return { useT: () => t };
});

const audit = (patch: Partial<SeoAudit> = {}): SeoAudit => ({
  id: 'a1',
  domain: 'acme.com',
  status: 'done',
  maxPages: 50,
  pagesRead: 12,
  score: 64,
  error: null,
  createdAt: '2026-12-27T09:00:00.000Z',
  ...patch,
});

const detail = (patch: Partial<SeoAuditDetail> = {}): SeoAuditDetail => ({
  ...audit(),
  page: 1,
  pageCount: 1,
  pages: [],
  report: {
    pages: { total: 12, problem: 2, warning: 7, fine: 3 },
    limit: null,
    blocked: 0,
    sitemap: 'read',
    issues: [
      {
        kind: 'not_loading',
        pages: [
          {
            url: 'https://acme.com/gone',
            detail: 'Error 404. Linked from https://acme.com/',
          },
        ],
      },
      {
        kind: 'title_duplicate',
        pages: [
          {
            url: 'javascript:alert(1)',
            detail: '<img src=x onerror=alert(1)>',
          },
          { url: 'https://acme.com/b' },
        ],
      },
      { kind: 'sitemap_none', pages: [] },
    ],
  },
  ...patch,
});

let audits: SeoAudit[];
let details: Record<string, SeoAuditDetail>;
let start: () => Response;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const posted = () =>
  api.request.mock.calls
    .filter(([, options]) => options?.method === 'POST')
    .map(([path, options]) => [
      path,
      options.body && JSON.parse(options.body as string),
    ]);

beforeEach(() => {
  audits = [];
  details = {};
  start = () => reply({ id: 'a1' }, 201);
  api.request.mockReset();
  api.request.mockImplementation(
    async (path: string, options: RequestInit = {}) => {
      if (path === '/seo/audits') {
        return options.method === 'POST'
          ? start()
          : reply({ maxPages: 50, perDay: 3, audits });
      }
      if (path.endsWith('/cancel')) {
        audits = [audit({ status: 'cancelled', score: null })];
        details.a1 = detail({ status: 'cancelled', report: null });
        return reply({ id: 'a1' });
      }
      const found = details[path.replace('/seo/audits/', '')];
      return found ? reply(found) : reply({}, 404);
    }
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const show = (address = 'acme.com') =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <SeoSiteAudit address={address} />
    </SWRConfig>
  );
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const START = 'Start full check';
const startButton = () => screen.findByRole('button', { name: START });
const running = () => {
  audits = [audit({ status: 'running', pagesRead: 3, score: null })];
  details.a1 = detail({
    status: 'running',
    pagesRead: 3,
    score: null,
    report: null,
  });
};

it('says what a check reads, and asks for nothing until pressed', async () => {
  show();

  expect(
    await screen.findByText(
      'We follow your links and sitemap and read up to 50 pages without running JavaScript. Free, 3 a day.'
    )
  ).toBeTruthy();
  expect(await startButton()).toBeTruthy();
  expect(posted()).toEqual([]);
});

it('starts a check of the website written above and shows how far it is', async () => {
  show('https://www.acme.com/pricing');
  await startButton();
  start = () => {
    running();
    return reply({ id: 'a1' }, 201);
  };

  press(START);

  expect(
    await screen.findByText('Checking acme.com. 3 of up to 50 pages read.')
  ).toBeTruthy();
  expect(posted()).toEqual([
    ['/seo/audits', { domain: 'https://www.acme.com/pricing' }],
  ]);
  expect(
    screen.getByRole('progressbar').getAttribute('aria-valuenow')
  ).toBe('3');
  expect(
    screen.getByRole('button', { name: START }).hasAttribute('disabled')
  ).toBe(true);
});

it('does not send what is not a website', async () => {
  show('not a website');
  await startButton();

  press(START);

  expect(
    await screen.findByText('Write a website above, like example.com.')
  ).toBeTruthy();
  expect(posted()).toEqual([]);
});

it('passes on why a check could not start', async () => {
  start = () =>
    reply(
      { message: 'You can check every page 3 times a day. Try again tomorrow.' },
      429
    );
  show();
  await startButton();

  press(START);

  expect(
    await screen.findByText(
      'You can check every page 3 times a day. Try again tomorrow.'
    )
  ).toBeTruthy();
});

it('keeps asking while a check runs, then shows the score and what is wrong', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  running();
  show();
  await screen.findByRole('progressbar');

  audits = [audit()];
  details.a1 = detail();
  await act(() => vi.advanceTimersByTimeAsync(3500));

  expect(await screen.findByText('64')).toBeTruthy();
  expect(screen.getByText('Weak')).toBeTruthy();
  expect(screen.getByText('12 pages read')).toBeTruthy();
  expect(
    screen.getByText('2 with problems, 7 with warnings, 3 fine')
  ).toBeTruthy();
  expect(screen.getByText('Page does not load')).toBeTruthy();
  expect(screen.getByText('Same title as another page')).toBeTruthy();
  expect(screen.getByText('No sitemap found')).toBeTruthy();
  expect(
    screen.getByText('Error 404. Linked from https://acme.com/')
  ).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'https://acme.com/gone' })
      .getAttribute('rel')
  ).toBe('noreferrer noopener');
});

it('shows what a stranger’s website says as text, and links only web addresses', async () => {
  audits = [audit()];
  details.a1 = detail();

  const { container } = show();

  expect(
    await screen.findByText('<img src=x onerror=alert(1)>')
  ).toBeTruthy();
  expect(container.querySelectorAll('img, script')).toHaveLength(0);
  expect(screen.getByText('javascript:alert(1)').closest('a')).toBeNull();
});

it('says when it stopped before the end', async () => {
  audits = [audit()];
  details.a1 = detail({
    report: {
      ...detail().report!,
      limit: 'pages',
      blocked: 2,
      sitemap: 'partial',
    },
  });

  show();

  expect(
    await screen.findByText(
      'We stopped at 12 pages, so your website may have more.'
    )
  ).toBeTruthy();
  expect(
    screen.getByText('robots.txt asked us to leave out 2 addresses.')
  ).toBeTruthy();
  expect(
    screen.getByText('We could only read part of your sitemap.')
  ).toBeTruthy();
});

it('says when the website asked it to slow down', async () => {
  audits = [audit()];
  details.a1 = detail({ report: { ...detail().report!, limit: 'busy' } });

  show();

  expect(
    await screen.findByText(
      'The website asked us to slow down, so we stopped after 12 pages.'
    )
  ).toBeTruthy();
});

it('says when it skipped addresses that differ after a question mark', async () => {
  audits = [audit()];
  details.a1 = detail({ report: { ...detail().report!, limit: 'variants' } });

  show();

  expect(
    await screen.findByText(
      'We skipped some addresses that differ only after a question mark. We read 3 of each, plus those in your sitemap.'
    )
  ).toBeTruthy();
  expect(screen.queryByText(/ran out of time/)).toBeNull();
});

it('stops a running check', async () => {
  running();
  show();
  await screen.findByRole('progressbar');

  press('Stop');

  expect(await screen.findByText('You stopped this check.')).toBeTruthy();
  expect(posted()).toEqual([['/seo/audits/a1/cancel', undefined]]);
});

it('says why a check failed', async () => {
  const error = 'This website turned our checker away (error 403).';
  audits = [audit({ status: 'failed', score: null, error })];
  details.a1 = detail({ status: 'failed', report: null, error });

  show();

  expect(await screen.findByText(error)).toBeTruthy();
});

it('opens an earlier check', async () => {
  audits = [
    audit(),
    audit({ id: 'a0', domain: 'old.com', score: 91 }),
  ];
  details.a1 = detail();
  details.a0 = detail({ id: 'a0', domain: 'old.com', score: 91 });
  show();
  await screen.findByText('64');

  press(/^Open the check of old\.com/);

  expect(await screen.findByText('91')).toBeTruthy();
  expect(screen.getByText('Good')).toBeTruthy();
});

it('offers another try when the checks cannot be read', async () => {
  const real = api.request.getMockImplementation()!;
  api.request.mockImplementationOnce(async () => reply({}, 500));
  show();

  await screen.findByText('We could not load your website checks.');
  api.request.mockImplementation(real);
  press('Try again');

  expect(await startButton()).toBeTruthy();
});
