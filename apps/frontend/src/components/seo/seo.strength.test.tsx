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
// the card borrows a number format from the plan, which can open the composer
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => vi.fn() })
);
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

  it('draws a line for each website, told apart by more than colour', async () => {
    read = () => reply(on(TWO));
    show();
    const card = await section();

    const graph = screen.getByRole('img');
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

  it('says in words where each line starts, ends and how far it moved', async () => {
    read = () => reply(on(TWO));
    show();
    await section();

    const words = screen.getByRole('img').getAttribute('aria-label')!;
    expect(words).toContain(
      'one.example: 17 on Dec 1, 20 on Dec 31, change +3'
    );
    expect(words).toContain(
      'two.example: 8.5 on Dec 30, 8.5 on Dec 31, change 0'
    );
    // not every reading in between
    expect(words).not.toContain('18');
  });

  // `count` days in a row from the first of October
  const readings = (count: number, rating: (i: number) => number) =>
    Array.from({ length: count }, (_, i): [string, number] => [
      new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10),
      rating(i),
    ]);

  it('keeps the words short however many readings there are', async () => {
    read = () =>
      reply(
        on([
          site(
            'one.example',
            readings(90, (i) => 10 + (i % 7))
          ),
        ])
      );
    show();
    await section();

    expect(
      screen.getByRole('img').getAttribute('aria-label')!.length
    ).toBeLessThan(120);
  });

  const ends = () =>
    [...screen.getByRole('img').parentElement!.nextElementSibling!.children].map(
      (p) => p.textContent
    );

  it.each([
    [['2026-12-01', '2026-12-31'], ['Dec 1', 'Dec 31']],
    [['2026-01-02', '2027-01-02'], ['Jan 2, 2026', 'Jan 2, 2027']],
  ])('dates both ends of a graph from %j', async ([from, to], said) => {
    read = () =>
      reply(
        on([
          site('one.example', [
            [from, 15],
            [to, 17],
          ]),
        ])
      );
    show();
    await section();

    expect(ends()).toEqual(said);
  });

  // the scale stands beside the graph, highest first
  const scale = () =>
    [...screen.getByRole('img').previousElementSibling!.children].map(
      (p) => p.textContent
    );

  it.each([
    [0, ['1', '0']],
    [8.5, ['10', '9', '8', '7']],
    [100, ['100', '99']],
  ])('draws websites that never moved from %d', async (rating, ticks) => {
    read = () =>
      reply(
        on([
          site('one.example', readings(3, () => rating)),
          site('two.example', readings(3, () => rating)),
        ])
      );
    show();
    await section();

    expect(scale()).toEqual(ticks);
    expect(screen.getByRole('img').innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('draws each website over its own days of the same time line', async () => {
    read = () =>
      reply(
        on([
          site('one.example', [
            ['2026-12-01', 10],
            ['2026-12-31', 12],
          ]),
          // watched from half way
          site('two.example', [
            ['2026-12-16', 10],
            ['2026-12-31', 12],
          ]),
          // read once, long before the others stopped
          site('three.example', [['2026-12-01', 11]]),
          site('four.example'),
        ])
      );
    show();
    await section();

    const lines = [...screen.getByRole('img').querySelectorAll('path')].map(
      (p) => p.getAttribute('d')!.match(/[ML][\d.]+/g)
    );
    expect(lines).toEqual([['M0', 'L100'], ['M50', 'L100'], ['M0']]);
  });

  it('dots only the latest of a website with more than 31 readings', async () => {
    read = () =>
      reply(
        on([
          site(
            'one.example',
            readings(40, (i) => 10 + i / 10)
          ),
          site(
            'two.example',
            readings(31, () => 5)
          ),
        ])
      );
    show();
    await section();

    const graph = screen.getByRole('img');
    expect(graph.querySelectorAll('circle')).toHaveLength(1 + 31);
    const [long] = graph.querySelectorAll('path');
    expect(long.getAttribute('d')!.match(/[ML][\d.]+/g)).toHaveLength(40);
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

  // what held the keyboard is gone with the row, so focus needs a new home
  it.each([
    ['one of two', TWO],
    [
      'one of a full list',
      [
        ...TWO,
        ...[3, 4, 5].map((n) => site(`site${n}.example`)),
      ],
    ],
  ])(
    'moves to the add field once %s is removed, and says so',
    async (_, sites) => {
      read = () => reply(on(sites));
      write = (_method, body) => {
        read = () => reply(on(sites.slice(1)));
        return reply(body);
      };
      show();
      await section();

      press('Remove one.example');

      await waitFor(() => expect(document.activeElement).toBe(field()));
      expect(screen.getByRole('status').textContent).toBe(
        'one.example removed'
      );
    }
  );

  it('says which website was added, as the server wrote it', async () => {
    show();
    await section();
    write = () => reply({ domain: 'one.example' }, 201);
    const status = screen.getByRole('status');
    // there before there is anything to say, or it is not read out
    expect(status.textContent).toBe('');

    add('HTTPS://One.example/pricing');

    await waitFor(() =>
      expect(status.textContent).toBe('one.example added')
    );
  });

  it.each([
    ['fails', () => reply({}, 500), true],
    ['is not confirmed', () => reply({}), false],
  ])(
    'announces nothing and keeps focus when removing %s',
    async (_, answer, confirmed) => {
      read = () => reply(on(TWO));
      write = answer;
      api.confirm.mockResolvedValue(confirmed);
      show();
      await section();

      press('Remove one.example');
      await waitFor(() => expect(api.confirm).toHaveBeenCalled());
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

      expect(screen.getByRole('status').textContent).toBe('');
      expect(document.activeElement).not.toBe(field());
    }
  );

  it('holds its place while it is loading', async () => {
    let answer: (value: Awaited<ReturnType<typeof reply>>) => void;
    read = () => new Promise((resolve) => (answer = resolve));
    const { container } = show();
    await waitFor(() => expect(api.request).toHaveBeenCalled());

    expect(container.querySelector('.animate-pulse')).toBeTruthy();
    expect(container.textContent).toBe('');

    await act(async () => answer(await reply(on(TWO))));

    await section();
    expect(container.querySelector('.animate-pulse')).toBeNull();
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
