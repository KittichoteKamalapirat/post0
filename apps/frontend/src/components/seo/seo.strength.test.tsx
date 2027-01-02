import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  SeoStrength,
  SeoStrengthSite,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoStrengthCard } from './seo.strength';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: api.confirm,
}));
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

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

const site = (
  domain: string,
  ratings: [string, number][] = [],
  change: SeoStrengthSite['change'] = null
): SeoStrengthSite => ({
  domain,
  rating: ratings.length ? ratings[ratings.length - 1][1] : null,
  points: ratings.map(([day, rating]) => ({ day, rating })),
  change,
});
// the UTC day the server says it is
const TODAY = '2027-01-02';
const on = (
  sites: SeoStrengthSite[],
  suggested: string | null = null,
  today = TODAY
): SeoStrength => ({ enabled: true, max: 5, today, sites, suggested });

const TWO = [
  site(
    'one.example',
    [
      ['2026-12-01', 17],
      ['2026-12-20', 18],
      ['2026-12-31', 20],
    ],
    { by: 3, days: 30 }
  ),
  site(
    'two.example',
    [
      ['2026-12-30', 8.5],
      ['2026-12-31', 8.5],
    ],
    { by: 0, days: 1 }
  ),
];

let read: () => ReturnType<typeof reply>;
let write: (
  method: string,
  body: { domain: string }
) => ReturnType<typeof reply>;
const sent = () =>
  api.request.mock.calls
    .filter(([, options]) => options?.method)
    .map(([path, options]) => [options.method, path, JSON.parse(options.body)]);

beforeEach(() => {
  read = () => reply(on([]));
  write = (_, body) => reply(body, 201);
  api.confirm.mockReset();
  api.confirm.mockResolvedValue(true);
  api.request.mockReset();
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    if (path !== '/seo/strength') {
      return reply({}, 404);
    }
    return options.method
      ? write(options.method, JSON.parse(options.body as string))
      : read();
  });
});
afterEach(cleanup);

const show = () =>
  render(
    <SWRConfig
      value={{
        provider: () => new Map(),
        dedupingInterval: 0,
        shouldRetryOnError: false,
      }}
    >
      <SeoStrengthCard />
    </SWRConfig>
  );
const section = () => screen.findByRole('region', { name: 'Website strength' });
const card = () => screen.getByRole('region', { name: 'Website strength' });
const field = () => screen.getByRole('textbox', { name: 'Add a website' });
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
const add = (domain: string) => {
  fireEvent.change(field(), { target: { value: domain } });
  press('Add');
};
const row = (domain: string) =>
  within(screen.getByRole('listitem', { name: domain }));

describe('website strength', () => {
  it.each([
    ['the feature is off', () => reply({ enabled: false })],
    ['the route is not there', () => reply({}, 404)],
  ])('shows nothing at all when %s', async (_, answer) => {
    read = answer;
    const { container } = show();

    await waitFor(() => expect(api.request).toHaveBeenCalled());
    // long enough for the answer to be in and drawn
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(container.textContent).toBe('');
  });

  it('says what it is and asks for a website when none is watched', async () => {
    show();

    const card = await section();

    expect(card.textContent).toContain(
      "How strong other sites' links make your website, from 0 to 100."
    );
    expect(card.textContent).toContain(
      'Add a website to start. We check it once a day.'
    );
    expect(field()).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('links the source next to the numbers, and names it nowhere else', async () => {
    read = () => reply(on(TWO));
    const { container } = show();

    await section();

    const link = screen.getByRole('link', { name: 'Domain Rating by Ahrefs' });
    expect(link.getAttribute('href')).toBe('https://ahrefs.com/');
    expect(container.innerHTML.match(/Ahrefs/g)).toHaveLength(1);
  });

  it('offers the website of the workspace as a first one', async () => {
    read = () => reply(on([], 'one.example'));
    show();
    await section();
    write = (_, body) => {
      read = () => reply(on([site(body.domain, [['2026-12-31', 17]])]));
      return reply(body, 201);
    };

    press('Watch one.example');

    await screen.findByRole('listitem', { name: 'one.example' });
    expect(sent()).toEqual([
      ['POST', '/seo/strength', { domain: 'one.example' }],
    ]);
  });

  it('shows one reading as a number, and says when the graph starts', async () => {
    read = () => reply(on([site('one.example', [[TODAY, 17]])]));
    show();
    await section();

    expect(row('one.example').getByText('17')).toBeTruthy();
    expect(row('one.example').getByText('first reading today')).toBeTruthy();
    expect(screen.getByText('The graph starts tomorrow.')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(card().textContent).not.toContain('last read');
  });

  it('does not call an old single reading today', async () => {
    read = () => reply(on([site('one.example', [['2026-01-05', 17]])]));
    show();
    await section();

    expect(row('one.example').getByText('17')).toBeTruthy();
    // dated beside the number, and once
    expect(row('one.example').getByText('last read Jan 5, 2026')).toBeTruthy();
    expect(row('one.example').queryByText(/first reading/)).toBeNull();
    // no reading today, so there may be no graph tomorrow
    expect(screen.queryByText('The graph starts tomorrow.')).toBeNull();
  });

  it('promises no graph tomorrow for a single reading of yesterday', async () => {
    read = () => reply(on([site('one.example', [['2027-01-01', 17]])]));
    show();
    await section();

    expect(
      row('one.example').getByText('first reading on Jan 1')
    ).toBeTruthy();
    expect(screen.queryByText('The graph starts tomorrow.')).toBeNull();
  });

  it('takes the day from the server, not from this clock', async () => {
    read = () =>
      reply(
        on([site('one.example', [['2026-03-10', 17]])], null, '2026-03-10')
      );
    show();
    await section();

    expect(row('one.example').getByText('first reading today')).toBeTruthy();
    expect(screen.getByText('The graph starts tomorrow.')).toBeTruthy();
  });

  it.each([
    ['2026-12-31', null],
    ['2026-12-30', 'last read Dec 30, 2026'],
  ])(
    'dates a number once it is more than 2 days old: %s',
    async (day, said) => {
      read = () =>
        reply(
          on([
            site(
              'one.example',
              [
                ['2026-12-01', 16],
                [day, 17],
              ],
              { by: 1, days: 30 }
            ),
          ])
        );
      show();
      await section();

      expect(row('one.example').queryByText(/^last read/)?.textContent ?? null)
        .toBe(said);
      expect(row('one.example').getByText('+1 in 30 days')).toBeTruthy();
    }
  );

  it('shows a website with no number yet', async () => {
    read = () => reply(on([site('one.example')]));
    show();
    await section();

    expect(row('one.example').getByText('no number yet')).toBeTruthy();
    expect(screen.queryByText('The graph starts tomorrow.')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('draws a line for each website, with its numbers in words', async () => {
    read = () => reply(on(TWO));
    show();
    const card = await section();

    const graph = screen.getByRole('img');
    const words = graph.getAttribute('aria-label')!;
    expect(words).toMatch(/one\.example: .*17.*18.*20/);
    expect(words).toMatch(/two\.example: .*8\.5.*8\.5/);
    const lines = graph.querySelectorAll('path');
    expect(lines).toHaveLength(2);
    // told apart by more than colour
    expect(lines[0].getAttribute('stroke-dasharray')).not.toBe(
      lines[1].getAttribute('stroke-dasharray')
    );
    expect(row('one.example').getByText('20')).toBeTruthy();
    expect(row('one.example').getByText('+3 in 30 days')).toBeTruthy();
    expect(row('two.example').getByText('8.5')).toBeTruthy();
    expect(row('two.example').getByText('no change')).toBeTruthy();
    expect(card.textContent).not.toContain('The graph starts tomorrow.');
  });

  it('labels the scale with whole numbers around the data', async () => {
    read = () =>
      reply(
        on([
          site('one.example', [
            ['2026-12-30', 17],
            ['2026-12-31', 19],
          ]),
        ])
      );
    show();
    await section();

    // the scale stands beside the graph, highest first
    const scale = screen.getByRole('img').previousElementSibling!;
    expect([...scale.children].map((p) => p.textContent)).toEqual([
      '20',
      '19',
      '18',
      '17',
      '16',
    ]);
  });

  it('says a drop and a change over a single day', async () => {
    read = () =>
      reply(
        on([
          site(
            'one.example',
            [
              ['2026-12-30', 19],
              ['2026-12-31', 17],
            ],
            { by: -2, days: 1 }
          ),
        ])
      );
    show();
    await section();

    expect(row('one.example').getByText('-2 in 1 day')).toBeTruthy();
  });

  it('adds a website, then empties the field', async () => {
    show();
    await section();
    write = (_, body) => {
      read = () => reply(on([site('one.example')]));
      return reply(body, 201);
    };

    add('HTTPS://One.example/pricing');

    await screen.findByRole('listitem', { name: 'one.example' });
    expect(sent()).toEqual([
      ['POST', '/seo/strength', { domain: 'HTTPS://One.example/pricing' }],
    ]);
    expect((field() as HTMLInputElement).value).toBe('');
  });

  it('refuses what is not a website without sending it', async () => {
    show();
    await section();

    add('not a website');

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Write a website like example.com.'
    );
    expect(sent()).toEqual([]);
  });

  it.each([
    [
      'what the server says',
      () => reply({ message: 'You can watch up to 5 websites.' }, 409),
      'You can watch up to 5 websites.',
    ],
    [
      'that it did not work',
      () => reply({ message: 'Internal server error' }, 500),
      'We could not save that. Try again.',
    ],
    [
      'that it did not work when nothing answers',
      () => Promise.reject(new Error('offline')),
      'We could not save that. Try again.',
    ],
  ])('says %s when adding fails', async (_, answer, said) => {
    show();
    await section();
    write = answer as typeof write;

    add('one.example');

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      said
    );
    expect((field() as HTMLInputElement).value).toBe('one.example');
  });

  it('has no room for a sixth website', async () => {
    read = () =>
      reply(on([1, 2, 3, 4, 5].map((n) => site(`site${n}.example`))));
    show();
    await section();

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('You can watch up to 5 websites.')).toBeTruthy();
  });

  it('removes a website once the customer confirms', async () => {
    read = () => reply(on(TWO));
    show();
    await section();
    write = (_, body) => {
      read = () => reply(on([TWO[1]]));
      return reply(body);
    };

    press('Remove one.example');

    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: 'one.example' })).toBeNull()
    );
    expect(api.confirm.mock.calls[0][0]).toContain('one.example');
    expect(sent()).toEqual([
      ['DELETE', '/seo/strength', { domain: 'one.example' }],
    ]);
  });

  it('keeps a website the customer does not want to remove', async () => {
    read = () => reply(on(TWO));
    api.confirm.mockResolvedValue(false);
    show();
    await section();

    press('Remove one.example');
    await waitFor(() => expect(api.confirm).toHaveBeenCalled());

    expect(sent()).toEqual([]);
    expect(screen.getByRole('listitem', { name: 'one.example' })).toBeTruthy();
  });

  it('says so when removing fails', async () => {
    read = () => reply(on(TWO));
    write = () => reply({}, 500);
    show();
    await section();

    press('Remove one.example');

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'We could not remove that website. Try again.'
    );
  });

  it('offers another try when it cannot be loaded', async () => {
    read = () => reply({}, 500);
    show();

    await screen.findByText('Could not load website strength.');
    read = () => reply(on(TWO));
    press('Try again');

    await section();
    expect(screen.getByRole('listitem', { name: 'one.example' })).toBeTruthy();
  });
});
