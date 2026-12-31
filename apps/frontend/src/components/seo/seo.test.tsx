import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  matchBrands,
  otherBrands,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  insights,
  summarize,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import { Seo } from './seo';
import { seoDate } from './seo.lookups';
import type { SeoAnswer, SeoCheck, SeoOverview } from './seo.types';
import type { SeoTodo } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import type { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  compose: vi.fn(),
  toast: vi.fn(),
  confirm: vi.fn(),
  decide: vi.fn(),
  // undefined where there is no paywall, as on an install without one
  paywall: undefined as ReturnType<typeof vi.fn> | undefined,
  createEnabled: true,
  seoEnabled: true,
}));
const nav = vi.hoisted(() => {
  let search = '';
  const listeners = new Set<() => void>();
  let last = '';
  return {
    last: () => last,
    get: () => search,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    push: (url: string) => {
      last = url;
      search = url.split('?')[1] ?? '';
      listeners.forEach((listener) => listener());
    },
  };
});

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
// its own behaviour is covered where the Create page uses it
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => api.compose })
);
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ createEnabled: api.createEnabled }),
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: api.confirm,
}));
vi.mock('@post0/frontend/components/layout/new-modal', () => ({
  useDecisionModal: () => ({ open: api.decide }),
  useModals: () => ({ openModal: vi.fn() }),
}));
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ role: 'ADMIN', seoEnabled: api.seoEnabled }),
}));
vi.mock('@post0/frontend/components/billing/post0.paywall', () => ({
  usePost0Paywall: () => api.paywall,
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: api.toast }),
}));
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    notFound: (): never => {
      throw new Error('NOT_FOUND');
    },
    useRouter: () => ({ push: nav.push }),
    useSearchParams: () =>
      new URLSearchParams(useSyncExternalStore(nav.subscribe, nav.get)),
  };
});
// the real translator over the real English file, so plurals and escaping
// behave as they do in the app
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

const overview = (patch: Partial<SeoOverview> = {}): SeoOverview => ({
  credits: { left: 294, limit: 300, monthly: true },
  cost: { answer: 1 },
  engines: [
    { id: 'chatgpt', label: 'ChatGPT' },
    { id: 'gemini', label: 'Gemini' },
    { id: 'google_ai_overview', label: 'Google AI Overviews' },
  ],
  checks: [],
  tracker: null,
  ...patch,
});

const BEST = 'Which tool schedules posts?';
const SCORE = 'AI named you in 1 of 4 answers';
const CHEAP = 'What is the cheapest scheduler?';
const BRAND = { brand: 'Tom & Jerry', domain: 'tomandjerry.com' };
const RIVALS = [{ name: 'Buffer', domain: 'buffer.com' }];

// an answer as it is stored, found being what the model listed from it
type Stored = Omit<SeoAnswer, 'brands'> & { found: string[] | null };

const answer = (
  id: string,
  question: string,
  engine: SeoAnswer['engine'],
  status: SeoAnswer['status'],
  patch: Partial<Stored> = {}
): Stored => ({
  id,
  question,
  engine,
  status,
  answer: null,
  citations: [],
  found: [],
  ...patch,
});

const cited = (url: string, title: string | null, domain: string) => ({
  url,
  title,
  domain,
  position: 1,
});

// a check as the server sends it, worked out by the code that does it there
const checked = (stored: Stored[], competitors = RIVALS): SeoCheck => {
  const known = [
    { name: BRAND.brand, domain: BRAND.domain, own: true },
    ...competitors.map((p) => ({ ...p, own: false })),
  ];
  const read = stored.map(({ found, ...rest }) => {
    const { citations } = rest;
    const answered = rest.status === 'answered';
    return {
      answer: {
        ...rest,
        citations,
        brands: answered
          ? matchBrands(rest.answer!, citations, known)
          : ([] as ReturnType<typeof matchBrands>),
      },
      others:
        answered && found ? otherBrands(rest.answer!, found, known) : null,
    };
  });
  const answers = read.map((p) => p.answer);
  return {
    id: 'c1',
    ...BRAND,
    status: 'done',
    error: null,
    createdAt: '2026-12-26T06:00:00.000Z',
    answers,
    summary: summarize(answers) as SeoCheck['summary'],
    insights: insights(
      read.map((p) => ({ ...p.answer, others: p.others })),
      BRAND,
      competitors
    ),
  };
};

const DONE: Stored[] = [
  answer('a1', BEST, 'chatgpt', 'answered', {
    answer:
      '## Picks\n**Tom & Jerry** is good. See [their guide](https://tomandjerry.com/guide) <img src=x onerror=alert(1)>',
    citations: [
      cited('https://tomandjerry.com/guide', 'The guide', 'tomandjerry.com'),
      cited('javascript:alert(1)', 'Bad one', 'bad.example'),
    ],
  }),
  answer('a2', BEST, 'gemini', 'answered', {
    answer: 'Most teams use Buffer.',
  }),
  answer('a3', BEST, 'google_ai_overview', 'no_answer'),
  answer('a4', CHEAP, 'chatgpt', 'answered', {
    answer: 'Buffer has a free plan, and Later too.',
    citations: [cited('https://reddit.com/r/scheduling', null, 'reddit.com')],
    found: ['Later'],
  }),
  answer('a5', CHEAP, 'gemini', 'failed'),
  answer('a6', CHEAP, 'google_ai_overview', 'answered', {
    answer: 'See the list.',
    citations: [cited('https://tomandjerry.com/list', null, 'tomandjerry.com')],
  }),
];

const done = checked(DONE);

const running: SeoCheck = {
  ...checked([
    answer('a1', BEST, 'chatgpt', 'answered', { answer: 'Buffer.' }),
    answer('a2', BEST, 'gemini', 'pending'),
    answer('a3', BEST, 'google_ai_overview', 'pending'),
  ]),
  status: 'running',
};

const SETUP = {
  brand: 'Post0 Inc',
  description: 'A post scheduler for small shops.',
  questions: [BEST, CHEAP],
  competitors: [{ name: 'Buffer', domain: 'buffer.com' }, { name: 'Later' }],
};

// a stranger's page, written to look like markup and links
const SITE: SiteCheckResult = {
  url: 'https://tomandjerry.com/',
  host: 'tomandjerry.com',
  checkedAt: '2026-12-27T01:00:00.000Z',
  score: 52,
  verdict: 'tomandjerry.com keeps out ChatGPT.',
  prompt: 'Make https://tomandjerry.com/ easier for AI assistants to read.',
  assistants: [
    { id: 'chatgpt', name: 'ChatGPT', bot: 'OAI-SearchBot', allowed: false },
    { id: 'claude', name: 'Claude', bot: 'Claude-SearchBot', allowed: true },
  ],
  checks: [
    {
      id: 'robots',
      label: 'Let every AI assistant in',
      status: 'warn',
      points: 24,
      max: 30,
      found: 'Your robots.txt keeps out ChatGPT.',
      fix: 'Add these lines to your robots.txt.',
      code: 'User-agent: OAI-SearchBot',
    },
    {
      id: 'title',
      label: 'The page has a title',
      status: 'pass',
      points: 5,
      max: 5,
      found: '<script>alert(0)</script>',
    },
  ],
  extras: [
    { id: 'llms', label: 'llms.txt', on: false, found: 'You have none.' },
  ],
  seen: {
    title: '<img src=x onerror=alert(1)>',
    description: 'javascript:alert(2)',
    heading: null,
    words: 1234,
    text: '<a href="https://evil.example">here</a> [there](javascript:alert(3))',
  },
};

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

let state: {
  overview: SeoOverview;
  checks: Record<string, SeoCheck>;
  start: () => Promise<unknown>;
  questions: () => Promise<unknown>;
  track: () => Promise<unknown>;
  setup: () => Promise<unknown>;
  site: () => Promise<unknown>;
  todos: () => Promise<unknown>;
};

const posted = (path: string) =>
  api.request.mock.calls
    .filter(([p, options]) => p === path && options?.method === 'POST')
    .map(([, options]) => JSON.parse(options.body));

beforeEach(() => {
  nav.push('/seo?tab=ai');
  state = {
    overview: overview(),
    checks: { c1: done },
    start: () => reply({ id: 'c1' }, 201),
    questions: () => reply({ questions: [] }),
    track: () => reply({ id: 't1' }, 201),
    setup: () => reply(SETUP, 201),
    site: () => reply(SITE, 201),
    todos: () => reply({ todos: [], making: false }),
  };
  api.request.mockReset();
  api.compose.mockReset();
  api.toast.mockReset();
  api.confirm.mockReset();
  api.confirm.mockResolvedValue(true);
  api.decide.mockReset();
  api.decide.mockResolvedValue(true);
  api.paywall = undefined;
  api.createEnabled = true;
  api.seoEnabled = true;
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    if (path === '/seo/checks') {
      return options.method === 'POST' ? state.start() : reply(state.overview);
    }
    if (path === '/seo/questions') {
      return state.questions();
    }
    if (path === '/seo/setup') {
      return state.setup();
    }
    if (path === '/seo/site') {
      return state.site();
    }
    // the check of every page has its own tests, see seo.audit.test.tsx
    if (path === '/seo/audits') {
      return reply({ maxPages: 50, perDay: 3, audits: [] });
    }
    if (path.startsWith('/seo/trackers')) {
      return options.method === 'DELETE' ? reply({ id: 't1' }) : state.track();
    }
    if (path.endsWith('/todos')) {
      return state.todos();
    }
    const id = path.replace('/seo/checks/', '');
    return state.checks[id] ? reply(state.checks[id]) : reply({}, 404);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const show = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <Seo />
    </SWRConfig>
  );

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

// the form without what a website says, as a customer opens it
const byHand = async () => {
  await screen.findByRole('button', { name: 'Fill in' });
  const open = screen.queryByRole('button', { name: 'Fill it in myself' });
  if (open) {
    fireEvent.click(open);
  }
};
const fill = async () => {
  await byHand();
  type('Brand name', 'Post0');
  type('Website', 'https://www.post0.ai/pricing');
  type('Question 1', BEST);
};

// the proxy only turns the plain address away, this holds whatever else gets here
it('is not found for a workspace without SEO, with nothing drawn or asked', () => {
  api.seoEnabled = false;

  expect(show).toThrow('NOT_FOUND');
  expect(document.body.textContent).toBe('');
  expect(api.request).not.toHaveBeenCalled();
});

it('shows the credits left, for a month or for good', async () => {
  show();
  expect(
    await screen.findByText('294 of 300 credits left this month')
  ).toBeTruthy();
  cleanup();

  state.overview = overview({
    credits: { left: 24, limit: 30, monthly: false },
  });
  show();
  expect(await screen.findByText('24 of 30 credits left')).toBeTruthy();
});

it('counts the cost from filled questions and chosen assistants', async () => {
  show();
  await fill();
  expect(screen.getByText('Uses 3 credits')).toBeTruthy();

  press('Add a question');
  expect(screen.getByText('Uses 3 credits')).toBeTruthy();
  type('Question 2', CHEAP);
  expect(screen.getByText('Uses 6 credits')).toBeTruthy();

  fireEvent.click(screen.getByRole('checkbox', { name: 'Gemini' }));
  fireEvent.click(
    screen.getByRole('checkbox', { name: 'Google AI Overviews' })
  );
  press('Remove question 2');
  expect(screen.getByText('Uses 1 credit')).toBeTruthy();
});

it('says what is wrong and sends nothing', async () => {
  show();
  await byHand();
  fireEvent.click(screen.getByRole('checkbox', { name: 'ChatGPT' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Gemini' }));
  fireEvent.click(
    screen.getByRole('checkbox', { name: 'Google AI Overviews' })
  );
  press('Add a rival');
  type('Rival 1 website', 'buffer.com');

  press('Start check');

  for (const text of [
    'Write your brand name.',
    'Write a website like example.com.',
    'Each rival needs a name. A website must look like example.com.',
    'Write at least one question.',
    'Choose at least one assistant.',
  ]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  type('Question 1', 'why');
  expect(
    screen.getByText(
      'Each question needs at least 5 characters, and no two can be the same.'
    )
  ).toBeTruthy();
  expect(posted('/seo/checks')).toEqual([]);
});

it('starts a check without the empty rows and shows its result', async () => {
  show();
  await fill();
  press('Add a question');
  press('Add a rival');
  press('Add a rival');
  type('Rival 2 name', 'Buffer');

  press('Start check');

  expect(await screen.findByText(SCORE)).toBeTruthy();
  expect(posted('/seo/checks')).toEqual([
    {
      brand: 'Post0',
      domain: 'https://www.post0.ai/pricing',
      competitors: [{ name: 'Buffer', domain: '' }],
      questions: [BEST],
      engines: ['chatgpt', 'gemini', 'google_ai_overview'],
    },
  ]);

  press('All checks');
  expect((screen.getByLabelText('Brand name') as HTMLInputElement).value).toBe(
    'Post0'
  );
});

it('will not start a check the credits do not cover', async () => {
  state.overview = overview({
    credits: { left: 2, limit: 300, monthly: true },
  });
  show();
  await fill();

  expect(
    screen.getByText(
      'This check needs 3 credits and you have 2. Remove some questions or assistants.'
    )
  ).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Start check' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
});

it.each([
  [
    409,
    'Not enough credits for this check',
    'You do not have enough credits for this check. Use fewer questions or assistants.',
  ],
  [
    429,
    'A check is already running. Wait for it to finish.',
    'A check is already running. Wait for it to finish.',
  ],
  [
    503,
    'AI search checks cannot be run right now',
    'AI search checks are not available right now. Please try again later.',
  ],
  [
    500,
    'boom',
    'Something went wrong. Look at your past results before you try again.',
  ],
])('explains a %i when starting', async (status, message, shown) => {
  state.start = () => reply({ message }, status);
  show();
  await fill();

  press('Start check');

  expect(await screen.findByText(shown)).toBeTruthy();
  expect(screen.getByLabelText('Brand name')).toBeTruthy();
});

it('gives one reason when a refused check also turns out short of credits', async () => {
  state.start = () => {
    state.overview = overview({
      credits: { left: 2, limit: 300, monthly: true },
    });
    return reply({ message: 'Not enough credits for this check' }, 409);
  };
  show();
  await fill();

  press('Start check');

  expect(
    await screen.findByText(
      'This check needs 3 credits and you have 2. Remove some questions or assistants.'
    )
  ).toBeTruthy();
  expect(screen.getAllByRole('alert')).toHaveLength(1);
});

it('sends the customer to past checks when the connection drops', async () => {
  state.start = () => Promise.reject(new TypeError('Failed to fetch'));
  show();
  await fill();
  const loads = () =>
    api.request.mock.calls.filter(
      ([path, options]) => path === '/seo/checks' && !options?.method
    ).length;
  const before = loads();

  press('Start check');

  // the server may carry on and charge, so it must not invite a second check
  expect(
    await screen.findByText(
      'Something went wrong. Look at your past results before you try again.'
    )
  ).toBeTruthy();
  expect(loads()).toBeGreaterThan(before);
});

it('leaves a customer who changed tab while a check started', async () => {
  let finish!: () => void;
  state.start = () =>
    new Promise(
      (resolve) => (finish = () => resolve(reply({ id: 'c1' }, 201)))
    );
  show();
  await fill();
  press('Start check');
  press('Keyword ideas');

  await act(async () => finish());

  expect(nav.get()).toBe('tab=keywords');
});

it('adds suggested questions after the ones already written', async () => {
  const suggested = [1, 2, 3, 4, 5].map((n) => `Suggested question ${n}?`);
  state.questions = () => reply({ questions: suggested }, 201);
  show();
  await byHand();
  press('Suggest questions');

  press('Write 5 questions');
  expect(screen.getByText('Write your brand and website first.')).toBeTruthy();

  await fill();
  type('What does your product do? One line is enough.', 'Schedules posts');
  press('Write 5 questions');

  expect(await screen.findByDisplayValue(suggested[4])).toBeTruthy();
  expect(screen.getByDisplayValue(BEST)).toBeTruthy();
  expect(screen.getByText('Uses 18 credits')).toBeTruthy();
  expect(posted('/seo/questions')).toEqual([
    {
      brand: 'Post0',
      domain: 'https://www.post0.ai/pricing',
      description: 'Schedules posts',
    },
  ]);
});

it('tells the customer when no questions could be written', async () => {
  state.questions = () =>
    reply({ message: 'AI generation failed, please try again later.' }, 500);
  show();
  await fill();
  press('Suggest questions');
  type('What does your product do? One line is enough.', 'Schedules posts');

  press('Write 5 questions');

  expect(
    await screen.findByText(
      'We could not write questions right now. Try again, or write your own.'
    )
  ).toBeTruthy();
});

it('writes a check id into the address safely', async () => {
  state.overview = overview({
    checks: [
      {
        id: 'a&b',
        brand: 'Acme',
        domain: 'acme.com',
        status: 'done',
        createdAt: '2026-12-26T06:00:00.000Z',
        named: 1,
        answered: 1,
      },
    ],
  });
  show();
  await screen.findByRole('button', { name: 'Fill in' });

  press('View the check for Acme');

  expect(nav.get()).toBe('result=a%26b');
});

it('lists past checks and opens one', async () => {
  state.overview = overview({
    checks: [
      {
        id: 'c1',
        brand: 'Tom & Jerry',
        domain: 'tomandjerry.com',
        status: 'done',
        createdAt: '2026-12-26T06:00:00.000Z',
        named: 2,
        answered: 4,
      },
    ],
  });
  show();

  expect(await screen.findByText('Named in 2 of 4 answers')).toBeTruthy();
  press('View the check for Tom & Jerry');

  expect(await screen.findByText(SCORE)).toBeTruthy();
});

it('shows each question and assistant as named, not named, no answer or failed', async () => {
  nav.push('/seo?result=c1');
  show();

  const best = (await screen.findByRole('rowheader', { name: BEST })).closest(
    'tr'
  )!;
  const cheap = screen.getByRole('rowheader', { name: CHEAP }).closest('tr')!;
  const cells = (row: HTMLElement) =>
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
  expect(cells(best)).toEqual([
    'ChatGPTNamed',
    'GeminiNot named',
    'Google AI OverviewsNo answer',
  ]);
  // the last one used their website without naming them
  expect(cells(cheap)).toEqual([
    'ChatGPTNot named',
    'GeminiFailed',
    'Google AI OverviewsNot named',
  ]);

  expect(screen.getByText(SCORE)).toBeTruthy();
  expect(screen.getByText('25')).toBeTruthy();
  expect(
    screen.getByText(/Your website was a source in 2 answers\./)
  ).toBeTruthy();
});

const section = (title: string) =>
  within(screen.getByText(title).closest('details')!);
const openCheck = async () => {
  nav.push('/seo?result=c1');
  show();
  await screen.findByText(SCORE);
};

it('ranks the brands, marking the customer and the ones found', async () => {
  await openCheck();
  const who = section('Who AI recommends');

  expect(
    who.getByText('Tom & Jerry (you)').closest('.bg-post0-fill')
  ).toBeTruthy();
  expect(who.getByText('Buffer').closest('.bg-post0-fill')).toBeNull();
  expect(who.getByText('in 2 answers')).toBeTruthy();
  expect(who.getAllByText('Not on your rivals list')).toHaveLength(1);
  expect(who.getByText('Later').parentElement!.parentElement!.textContent).toBe(
    'LaterNot on your rivals list'
  );
});

it('keeps a rival the customer listed that no answer named', async () => {
  state.checks.c1 = checked(DONE, [
    ...RIVALS,
    { name: 'Hootsuite', domain: 'hootsuite.com' },
  ]);
  await openCheck();
  const row =
    section('Who AI recommends').getByText('Hootsuite').parentElement!
      .parentElement!.parentElement!;

  expect(row.textContent).toBe('Hootsuitein 0 answers');
});

it('keeps every rival and only ten of the brands found', async () => {
  const found = Array.from({ length: 14 }, (_, i) => ({
    name: `Found ${i + 1}`,
    kind: 'other' as const,
    count: 3,
  }));
  state.checks.c1 = {
    ...done,
    insights: {
      ...done.insights,
      brands: [...found, ...done.insights.brands],
    },
  };
  await openCheck();
  const who = section('Who AI recommends');

  expect(who.getByText('Found 10')).toBeTruthy();
  expect(who.queryByText('Found 11')).toBeNull();
  expect(who.getByText('Buffer')).toBeTruthy();
  expect(who.getByText('Tom & Jerry (you)')).toBeTruthy();
});

it('says what kind each cited site is and links an example', async () => {
  await openCheck();
  const sites = section('Sites AI reads');

  for (const label of ['Your site', 'Community']) {
    expect(sites.getByText(label)).toBeTruthy();
  }
  // nothing to say about an ordinary website
  expect(sites.getByText('bad.example').textContent).toBe('bad.example');
  const link = sites.getByRole('link', { name: 'The guide' });
  expect(link.getAttribute('href')).toBe('https://tomandjerry.com/guide');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
  expect(sites.getByRole('link', { name: 'Example page' })).toBeTruthy();
  expect(sites.getByText('Bad one')).toBeTruthy();
  expect(sites.queryByRole('link', { name: 'Bad one' })).toBeNull();
});

const IDEA = `Answer this question people ask AI: "${CHEAP}". Show how Tom & Jerry helps.`;

it('turns a missed question into a video, a copied idea or a post', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  await openCheck();
  const missing = section('Where you are missing');

  expect(missing.getByText('AI named Buffer, Later instead')).toBeTruthy();
  const video = missing.getByRole('link', { name: `Make a video: ${CHEAP}` });
  const address = new URL(video.getAttribute('href')!, 'https://post0.test');
  expect(address.pathname).toBe('/create');
  expect(Object.fromEntries(address.searchParams)).toEqual({
    format: 'tips',
    idea: IDEA,
    write: '1',
  });

  await act(async () => press(`Copy post idea: ${CHEAP}`));
  expect(writeText).toHaveBeenCalledWith(IDEA);
  expect(api.toast).toHaveBeenCalledWith('Copied', 'success');

  press(`Write a post: ${CHEAP}`);
  expect(api.compose).toHaveBeenCalledWith([{ content: CHEAP }]);
});

it('says nothing about who was named where that is unknown', async () => {
  state.checks.c1 = {
    ...done,
    insights: {
      ...done.insights,
      gaps: [{ question: CHEAP, brands: null }],
    },
  };
  await openCheck();
  const missing = section('Where you are missing');

  expect(missing.getByText(CHEAP)).toBeTruthy();
  expect(missing.queryByText(/AI named/)).toBeNull();
  expect(
    missing.getByRole('button', { name: `Write a post: ${CHEAP}` })
  ).toBeTruthy();
});

it('writes a long or odd question into the address and the post safely', async () => {
  const question = `Is <b>this</b> & that ${'x'.repeat(430)}\u{1F600}`;
  state.checks.c1 = {
    ...done,
    insights: { ...done.insights, gaps: [{ question, brands: [] }] },
  };
  await openCheck();
  const missing = section('Where you are missing');

  expect(missing.getByText('AI named no brand here.')).toBeTruthy();
  const href = missing.getByRole('link').getAttribute('href')!;
  const idea = new URL(href, 'https://post0.test').searchParams.get('idea')!;
  expect(idea.length).toBeLessThanOrEqual(500);
  expect(idea).not.toMatch(/\p{Surrogate}/u);

  press(`Write a post: ${question}`);
  expect(api.compose.mock.calls[0][0][0].content).toContain(
    'Is &lt;b&gt;this&lt;/b&gt; &amp; that'
  );
});

it('offers no video where Create is switched off', async () => {
  api.createEnabled = false;
  await openCheck();

  expect(screen.queryByRole('link', { name: /Make a video/ })).toBeNull();
  expect(
    screen.getByRole('button', { name: `Write a post: ${CHEAP}` })
  ).toBeTruthy();
});

it('says so when the customer is missing nowhere', async () => {
  state.checks.c1 = {
    ...done,
    insights: { ...done.insights, gaps: [] },
  };
  await openCheck();

  // true under a score of 25%: one assistant of three is enough to not be a gap
  expect(
    screen.getByText('At least one assistant named you for every question.')
  ).toBeTruthy();
});

it('shows no insights when nothing was answered', async () => {
  state.checks.c1 = {
    ...done,
    insights: {
      score: null,
      brands: [{ name: 'Tom & Jerry', kind: 'own', count: 0 }],
      sources: [],
      gaps: [],
    },
  };
  nav.push('/seo?result=c1');
  show();

  expect(
    await screen.findByRole('heading', {
      name: 'No assistant gave an answer this time',
    })
  ).toBeTruthy();
  expect(screen.queryByText('Who AI recommends')).toBeNull();
  expect(screen.queryByText('Where you are missing')).toBeNull();
});

it('opens an answer as plain text and links only web sources', async () => {
  nav.push('/seo?result=c1');
  show();
  const best = (await screen.findByRole('rowheader', { name: BEST })).closest(
    'tr'
  )!;
  expect(screen.queryByText('Sources')).toBeNull();

  fireEvent.click(within(best).getByRole('button', { name: 'ChatGPT: Named' }));

  expect(screen.getByText(/is good\. See their guide/).textContent).toBe(
    'Picks\nTom & Jerry is good. See their guide <img src=x onerror=alert(1)>'
  );
  expect(document.querySelector('img')).toBeNull();
  const opened = within(screen.getByText('Answer from ChatGPT').parentElement!);
  const link = opened.getByRole('link', { name: 'The guide' });
  expect(link.getAttribute('href')).toBe('https://tomandjerry.com/guide');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
  expect(opened.getByText('Bad one', { exact: false })).toBeTruthy();
  expect(opened.queryByRole('link', { name: 'Bad one' })).toBeNull();

  fireEvent.click(within(best).getByRole('button', { name: 'ChatGPT: Named' }));
  expect(screen.queryByText('Sources')).toBeNull();
});

it('shows progress while running and asks again until it is done', async () => {
  vi.useFakeTimers();
  state.checks.c1 = running;
  nav.push('/seo?result=c1');
  show();
  await act(() => vi.advanceTimersByTimeAsync(0));

  expect(screen.getByText('1 of 3 answers in')).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
    '1'
  );
  expect(screen.getAllByText('Waiting')).toHaveLength(2);
  expect(screen.queryByText(SCORE)).toBeNull();

  state.checks.c1 = done;
  await act(() => vi.advanceTimersByTimeAsync(10000));

  expect(screen.getByText(SCORE)).toBeTruthy();
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('says why a failed check failed', async () => {
  state.checks.c1 = {
    ...done,
    status: 'failed',
    error: 'No assistant could answer this time. Your credits were given back.',
  };
  nav.push('/seo?result=c1');
  show();

  expect(
    await screen.findByText(
      'No assistant could answer this time. Your credits were given back.'
    )
  ).toBeTruthy();
});

it('says when a check does not exist', async () => {
  nav.push('/seo?result=gone');
  show();

  expect(await screen.findByText('We could not find this check.')).toBeTruthy();
});

it('offers to try again when the page cannot load', async () => {
  api.request.mockImplementationOnce(() => reply({}, 500));
  nav.push('/seo?tab=ai');
  show();

  expect(await screen.findByText('Could not load AI search.')).toBeTruthy();
  press('Try again');

  expect(await screen.findByRole('button', { name: 'Fill in' })).toBeTruthy();
});

// one point of the weekly history, `daysAgo` before the 27th of December
const point = (
  checkId: string,
  daysAgo: number,
  percent: number | null,
  status: 'done' | 'failed' = 'done'
) => ({
  checkId,
  status,
  createdAt: new Date(Date.UTC(2026, 11, 27 - daysAgo, 12)).toISOString(),
  score: percent === null ? null : { percent, mentioned: 1, answered: 4 },
});
const day = (checkId: { createdAt: string }) => seoDate(checkId.createdAt);
// "last week" is only said of a check that is recent, so these name the day
const today = () => vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));

const tracker = (
  history: ReturnType<typeof point>[],
  patch: Partial<NonNullable<SeoOverview['tracker']>> = {}
): NonNullable<SeoOverview['tracker']> => ({
  id: 't1',
  ...BRAND,
  questions: [BEST, CHEAP],
  engines: ['chatgpt', 'gemini'],
  nextRunAt: '2027-01-03T12:00:00.000Z',
  pausedReason: null,
  weeklyCredits: 4,
  emailEnabled: true,
  history,
  ...patch,
});

const weekly = () =>
  screen.findByRole('region', { name: 'Your weekly AI score' });

it('shows no weekly score until a check is repeated weekly', async () => {
  show();
  await screen.findByRole('button', { name: 'Fill in' });

  expect(
    screen.queryByRole('region', { name: 'Your weekly AI score' })
  ).toBeNull();
});

it('shows the latest weekly score, when it runs next and what it uses', async () => {
  today();
  const history = [point('c0', 7, 25), point('c1', 0, 50)];
  state.overview = overview({ tracker: tracker(history) });
  show();
  const card = within(await weekly());

  expect(card.getByText('50%')).toBeTruthy();
  expect(card.getByText('Up 25 points since last week')).toBeTruthy();
  expect(
    card.getByText(`Next check: ${seoDate('2027-01-03T12:00:00.000Z')}`)
  ).toBeTruthy();
  expect(card.getByText('Uses up to 4 credits a week')).toBeTruthy();
  expect(
    card.getByRole('button', { name: `${day(history[0])}: 25%` })
  ).toBeTruthy();

  fireEvent.click(
    card.getByRole('button', { name: `${day(history[1])}: 50%` })
  );
  expect(await screen.findByText(SCORE)).toBeTruthy();
});

it.each([
  ['one point', [point('c1', 0, 50)]],
  ['three', [point('c0', 14, 15), point('c1', 7, 40), point('c2', 0, 50)]],
])('writes the first and last day under %s', async (_, history) => {
  state.overview = overview({ tracker: tracker(history) });
  show();
  const card = within(await weekly());

  // a phone has no hover to read a bar's day from
  for (const [index, shown] of history.entries()) {
    const end = index === 0 || index === history.length - 1;
    expect(card.queryAllByText(day(shown))).toHaveLength(end ? 1 : 0);
  }
});

it.each([
  ['the first run', [point('c1', 0, 50)], 'First week'],
  [
    'a rise of one',
    [point('c0', 7, 49), point('c1', 0, 50)],
    'Up 1 point since last week',
  ],
  [
    'a fall',
    [point('c0', 7, 60), point('c1', 0, 50)],
    'Down 10 points since last week',
  ],
  ['no change', [point('c0', 7, 50), point('c1', 0, 50)], 'Same as last week'],
  [
    'a week without answers in between',
    [point('c0', 7, 40), point('cx', 3, null), point('c1', 0, 50)],
    'Up 10 points since last week',
  ],
])('says how the score moved after %s', async (_, history, words) => {
  today();
  state.overview = overview({ tracker: tracker(history) });
  show();

  expect(within(await weekly()).getByText(words)).toBeTruthy();
});

it.each([
  ['the last check is weeks old', '2027-01-20T12:00:00Z', [7, 0]],
  ['the two are days apart', '2026-12-28T12:00:00Z', [3, 0]],
])('names the day it compares with when %s', async (_, now, [then, last]) => {
  vi.setSystemTime(new Date(now));
  const history = [point('c0', then, 40), point('c1', last, 50)];
  state.overview = overview({ tracker: tracker(history) });
  show();

  expect(
    within(await weekly()).getByText(`Up 10 points since ${day(history[0])}`)
  ).toBeTruthy();
});

it('names the day of the last score when it is more than a week old', async () => {
  const history = [point('c0', 30, 40), point('c1', 0, 50)];
  state.overview = overview({ tracker: tracker(history) });
  show();

  expect(
    within(await weekly()).getByText(`Up 10 points since ${day(history[0])}`)
  ).toBeTruthy();
});

it.each([
  [
    'was not charged for a week that failed',
    'failed' as const,
    'We could not check this week. You were not charged.',
  ],
  [
    'was charged and got no answer',
    'done' as const,
    'No assistant gave an answer this time',
  ],
])('keeps the last score and its date when it %s', async (_, status, words) => {
  const history = [
    point('c0', 14, 15),
    point('c1', 7, 40),
    point('c2', 0, null, status),
  ];
  state.overview = overview({ tracker: tracker(history) });
  show();
  const card = within(await weekly());

  expect(card.getByText(words)).toBeTruthy();
  expect(card.getByText('40%')).toBeTruthy();
  expect(card.getByText(`on ${day(history[1])}`)).toBeTruthy();
  expect(card.queryByText(/points|Same as|First week/)).toBeNull();
  expect(
    card.getByRole('button', { name: `${day(history[2])}: no answers` })
  ).toBeTruthy();
});

it('says why a weekly check is paused, and what starts it again', async () => {
  state.overview = overview({
    tracker: tracker([point('c1', 0, 50)], { pausedReason: 'credits' }),
  });
  show();
  const card = within(await weekly());

  expect(
    card.getByText(
      'Paused: not enough credits. It starts again when you have 4 credits.'
    )
  ).toBeTruthy();
  expect(card.queryByText(/Next check/)).toBeNull();
});

const free = (left: number) => ({ left, limit: 30, monthly: false });

it.each([
  ['used up', 0, 'Paused: your free credits are used up.'],
  [
    'short of a week',
    3,
    'Paused: your free credits do not cover a weekly check.',
  ],
])(
  'promises a free workspace with its credits %s nothing, and offers a plan',
  async (_, left, words) => {
    state.overview = overview({
      credits: free(left),
      tracker: tracker([point('c1', 0, 50)], { pausedReason: 'credits' }),
    });
    show();
    const card = within(await weekly());

    expect(card.getByText(words)).toBeTruthy();
    expect(card.queryByText(/starts again|Next check/)).toBeNull();
    await act(async () => press('Upgrade to Post0 Pro'));

    expect(api.decide).toHaveBeenCalledWith(
      expect.objectContaining({ approveLabel: 'Move to billing' })
    );
    expect(nav.last()).toBe('/billing');
  }
);

it('gives a free workspace no date for a check its credits cannot pay', async () => {
  // not paused yet: the last run has just taken what was left
  state.overview = overview({
    credits: free(0),
    tracker: tracker([point('c1', 0, 50)]),
  });
  show();
  const card = within(await weekly());

  expect(card.getByText('Paused: your free credits are used up.')).toBeTruthy();
  expect(card.queryByText(/Next check/)).toBeNull();
});

it('offers more credits next to a plan for a paused week, where they are sold', async () => {
  state.overview = overview({
    credits: { ...free(0), canBuy: true },
    tracker: tracker([point('c1', 0, 50)], { pausedReason: 'credits' }),
  });
  show();
  const card = within(await weekly());

  expect(
    card.getByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeTruthy();
  expect(card.getByRole('button', { name: 'Get more credits' })).toBeTruthy();
});

it('opens the paywall where there is one', async () => {
  api.paywall = vi.fn();
  state.overview = overview({
    credits: free(0),
    tracker: tracker([point('c1', 0, 50)], { pausedReason: 'credits' }),
  });
  show();
  await weekly();

  await act(async () => press('Upgrade to Post0 Pro'));

  expect(api.paywall).toHaveBeenCalled();
  expect(api.decide).not.toHaveBeenCalled();
});

it('stops the weekly check only after the customer says so', async () => {
  state.overview = overview({ tracker: tracker([point('c1', 0, 50)]) });
  api.confirm.mockResolvedValueOnce(false);
  const deleted = () =>
    api.request.mock.calls.filter(([, options]) => options?.method === 'DELETE')
      .length;
  show();
  await weekly();

  await act(async () => press('Stop weekly check'));
  expect(deleted()).toBe(0);

  state.overview = overview();
  await act(async () => press('Stop weekly check'));

  expect(api.request).toHaveBeenCalledWith('/seo/trackers/t1', {
    method: 'DELETE',
  });
  expect(
    screen.queryByRole('region', { name: 'Your weekly AI score' })
  ).toBeNull();
});

const EMAIL = 'Email me the weekly result';
const emailSwitch = async () =>
  within(await weekly()).getByRole('switch', { name: EMAIL });

it('turns the weekly email off from the weekly card', async () => {
  const history = [point('c1', 0, 50)];
  state.overview = overview({ tracker: tracker(history) });
  state.track = () => {
    state.overview = overview({
      tracker: tracker(history, { emailEnabled: false }),
    });
    return reply({ id: 't1' });
  };
  show();
  const toggle = await emailSwitch();
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(
    screen.getByText(
      'Everyone in this workspace gets it, unless they turn it off for themselves.'
    )
  ).toBeTruthy();

  await act(async () => fireEvent.click(toggle));

  expect(api.request).toHaveBeenCalledWith('/seo/trackers/t1', {
    method: 'PUT',
    body: JSON.stringify({ emailEnabled: false }),
  });
  expect((await emailSwitch()).getAttribute('aria-checked')).toBe('false');
});

it.each([
  ['refused', () => reply({}, 500)],
  ['lost', () => Promise.reject(new Error('offline'))],
])(
  'leaves the weekly email as it was when the change is %s',
  async (_, answered) => {
    state.overview = overview({ tracker: tracker([point('c1', 0, 50)]) });
    state.track = answered;
    show();
    const toggle = await emailSwitch();

    await act(async () => fireEvent.click(toggle));

    expect(screen.getByText('We could not save that. Try again.')).toBeTruthy();
    expect((await emailSwitch()).getAttribute('aria-checked')).toBe('true');
  }
);

const openDone = async () => {
  nav.push('/seo?result=c1');
  show();
  await screen.findByText(SCORE);
};

it('offers to repeat a finished check every week, and says what that costs', async () => {
  state.track = () => {
    state.overview = overview({ tracker: tracker([point('c1', 0, 25)]) });
    return reply({ id: 't1' }, 201);
  };
  await openDone();

  expect(
    screen.getByText('2 questions x 3 assistants: up to 6 credits a week.')
  ).toBeTruthy();
  expect(screen.queryByText(/Only your first/)).toBeNull();
  expect(screen.queryByText(/free credits|monthly credits renew/)).toBeNull();
  await act(async () => press('Start the weekly check'));

  expect(posted('/seo/trackers')).toEqual([{ checkId: 'c1' }]);
  expect(screen.getByText('Weekly check is on')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'Start the weekly check' })
  ).toBeNull();
});

const weeklyButton = () =>
  screen.getByRole('button', {
    name: 'Start the weekly check',
  }) as HTMLButtonElement;

it('warns a free workspace that the weekly check will run out', async () => {
  state.overview = overview({ credits: free(24) });
  await openDone();

  expect(
    screen.getByText(
      'Your free credits do not renew. The weekly check pauses when they run out.'
    )
  ).toBeTruthy();
  expect(weeklyButton().disabled).toBe(false);
});

it('does not start a weekly check a free workspace cannot pay for once', async () => {
  state.overview = overview({ credits: free(3) });
  await openDone();

  expect(
    screen.getByText(
      'A weekly check needs a plan with monthly credits. A week uses 6 credits and you have 3.'
    )
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeTruthy();
  expect(weeklyButton().disabled).toBe(true);
  await act(async () => press('Start the weekly check'));
  expect(posted('/seo/trackers')).toEqual([]);
});

it('names more credits as a way to start it too, where they are sold', async () => {
  state.overview = overview({ credits: { ...free(3), canBuy: true } });
  await openDone();

  expect(
    screen.getByText(
      'A weekly check needs more credits or a plan with monthly credits. A week uses 6 credits and you have 3.'
    )
  ).toBeTruthy();
  const card = within(weeklyButton().parentElement!);
  expect(
    card.getByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeTruthy();
  expect(card.getByRole('button', { name: 'Get more credits' })).toBeTruthy();
});

it('does not start it for a paid workspace short of one run, and says until when', async () => {
  state.overview = overview({
    credits: { left: 3, limit: 300, monthly: true },
  });
  await openDone();

  expect(
    screen.getByText(
      'A week uses 6 credits and you have 3. You can start it when your monthly credits renew.'
    )
  ).toBeTruthy();
  expect(weeklyButton().disabled).toBe(true);
  // there is a plan already
  expect(
    screen.queryByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeNull();
  await act(async () => press('Start the weekly check'));
  expect(posted('/seo/trackers')).toEqual([]);
});

it('says only the first 5 questions are repeated', async () => {
  state.checks.c1 = checked(
    [1, 2, 3, 4, 5, 6, 7].map((n) =>
      answer(`a${n}`, `Question ${n}?`, 'chatgpt', 'answered', {
        answer: 'Buffer.',
      })
    )
  );
  nav.push('/seo?result=c1');
  show();

  expect(
    await screen.findByText(
      '5 questions x 1 assistant: up to 5 credits a week.'
    )
  ).toBeTruthy();
  expect(
    screen.getByText('Only your first 5 questions are tracked.')
  ).toBeTruthy();
});

it('says why a weekly check could not start', async () => {
  state.track = () =>
    reply({ message: 'Something else is being started.' }, 429);
  await openDone();

  await act(async () => press('Start the weekly check'));

  expect(screen.getByText('Something else is being started.')).toBeTruthy();
  expect(weeklyButton().disabled).toBe(false);
});

it('shows the weekly check it did not know of when a start is refused for it', async () => {
  state.track = () => {
    // started from another tab
    state.overview = overview({ tracker: tracker([point('c9', 0, 50)]) });
    return reply(
      { message: 'You already have a weekly check. Stop it first.' },
      409
    );
  };
  await openDone();

  await act(async () => press('Start the weekly check'));

  expect(
    screen.getByText('You already have a weekly check. Stop it first.')
  ).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'Start the weekly check' })
  ).toBeNull();
  await act(async () => press('All checks'));
  expect(await weekly()).toBeTruthy();
});

it('does not offer a second weekly check', async () => {
  state.overview = overview({ tracker: tracker([point('c9', 0, 50)]) });
  await openDone();

  expect(
    screen.queryByRole('button', { name: 'Start the weekly check' })
  ).toBeNull();
  expect(screen.queryByText('Weekly check is on')).toBeNull();
});

const value = (label: string) =>
  (screen.getByLabelText(label) as HTMLInputElement).value;
const DESCRIPTION = 'What does your product do? One line is enough.';
const FILL = 'Fill in';
// the first step on screen while a website is read
const READING = 'Opening your website';
const FILLED =
  'Filled in. We never change what you typed. Check everything before you start.';

const website = async (address: string) => {
  await screen.findByRole('button', { name: FILL });
  type('Website', address);
};
// a setup that answers when the test says so
const heldSetup = () => {
  let finish!: () => void;
  state.setup = () =>
    new Promise((resolve) => (finish = () => resolve(reply(SETUP, 201))));
  return () => act(async () => finish());
};

it('fills the form from a website, all of it still to be changed', async () => {
  show();
  await website('https://www.post0.ai/pricing');
  press(FILL);

  expect(await screen.findByText(FILLED)).toBeTruthy();
  expect(posted('/seo/setup')).toEqual([
    { domain: 'https://www.post0.ai/pricing' },
  ]);
  expect(value('Website')).toBe('https://www.post0.ai/pricing');
  expect(value('Brand name')).toBe('Post0 Inc');
  expect(value(DESCRIPTION)).toBe(SETUP.description);
  expect(value('Question 1')).toBe(BEST);
  expect(value('Question 2')).toBe(CHEAP);
  expect(screen.queryByLabelText('Question 3')).toBeNull();
  expect(value('Rival 1 name')).toBe('Buffer');
  expect(value('Rival 1 website')).toBe('buffer.com');
  expect(value('Rival 2 name')).toBe('Later');
  expect(value('Rival 2 website')).toBe('');
  // nothing is started, and so nothing is charged
  expect(posted('/seo/checks')).toEqual([]);

  type('Brand name', 'Post0');
  expect(value('Brand name')).toBe('Post0');
});

it('leaves what the customer wrote, and adds its questions after theirs', async () => {
  show();
  await website('post0.ai');
  await byHand();
  type('Brand name', 'Mine');
  type('Question 1', 'My own question?');
  press('Add a question');
  // the same one as the website's, said differently
  type('Question 2', BEST.toUpperCase());
  press('Add a rival');
  type('Rival 1 name', 'Hootsuite');
  press(FILL);

  expect(await screen.findByText(FILLED)).toBeTruthy();
  expect(value('Brand name')).toBe('Mine');
  expect(value('Question 1')).toBe('My own question?');
  expect(value('Question 2')).toBe(BEST.toUpperCase());
  expect(value('Question 3')).toBe(CHEAP);
  expect(screen.queryByLabelText('Question 4')).toBeNull();
  expect(value('Rival 1 name')).toBe('Hootsuite');
  expect(screen.queryByLabelText('Rival 2 name')).toBeNull();
  expect(value(DESCRIPTION)).toBe(SETUP.description);
});

it('adds no question past the ten the form takes', async () => {
  show();
  await website('post0.ai');
  await byHand();
  for (let i = 1; i <= 9; i++) {
    if (i > 1) {
      press('Add a question');
    }
    type(`Question ${i}`, `My question number ${i}?`);
  }
  press(FILL);

  expect(await screen.findByText(FILLED)).toBeTruthy();
  expect(value('Question 9')).toBe('My question number 9?');
  expect(value('Question 10')).toBe(BEST);
  expect(screen.queryByLabelText('Question 11')).toBeNull();
});

it('keeps what was typed while the website was read', async () => {
  const finish = heldSetup();
  show();
  await website('post0.ai');
  await byHand();
  press(FILL);
  expect(screen.getByText(READING)).toBeTruthy();

  type('Brand name', 'Typed meanwhile');
  type('Question 1', 'Typed meanwhile too?');
  await finish();

  expect(value('Brand name')).toBe('Typed meanwhile');
  expect(value('Question 1')).toBe('Typed meanwhile too?');
  expect(value('Question 2')).toBe(BEST);
});

it('does not fill in one website with what another said', async () => {
  const CHANGED =
    'Nothing was filled in, because you changed the website while we read it.';
  const finish = heldSetup();
  show();
  await website('post0.ai');
  press(FILL);

  type('Website', 'other.com');
  // said at once, not when the answer about the other website arrives
  expect(screen.getByText(CHANGED)).toBeTruthy();
  expect(screen.queryByText(READING)).toBeNull();
  await finish();

  expect(screen.getByText(CHANGED)).toBeTruthy();
  // nothing to show, so the rest of the form stays away
  expect(screen.queryByLabelText('Brand name')).toBeNull();
  expect(screen.queryByText(FILLED)).toBeNull();
});

const OTHER_SETUP = {
  brand: 'Table Co',
  description: 'Books tables for small restaurants.',
  questions: ['Which app books tables?', 'What do restaurants use to book?'],
  competitors: [
    { name: 'OpenTable', domain: 'opentable.com' },
    { name: 'Resy', domain: 'resy.com' },
  ],
};
const fillFromAnother = async (setup: object = OTHER_SETUP) => {
  state.setup = () => reply(setup, 201);
  type('Website', 'other.com');
  await act(async () => press(FILL));
};
const rows = (label: RegExp) =>
  screen
    .queryAllByLabelText(label)
    .map((input) => (input as HTMLInputElement).value);
const questions = () => rows(/^Question \d+$/);
const rivals = () => rows(/^Rival \d+ name$/);

it('replaces what the last fill put with what the next website says', async () => {
  show();
  await website('post0.ai');
  await act(async () => press(FILL));

  await fillFromAnother();

  expect(value('Brand name')).toBe('Table Co');
  expect(value(DESCRIPTION)).toBe(OTHER_SETUP.description);
  expect(questions()).toEqual(OTHER_SETUP.questions);
  expect(rivals()).toEqual(['OpenTable', 'Resy']);
  expect(value('Rival 1 website')).toBe('opentable.com');
  expect(screen.getByText(FILLED)).toBeTruthy();
});

it('leaves nothing of the last website where the next says nothing', async () => {
  show();
  await website('post0.ai');
  await act(async () => press(FILL));

  await fillFromAnother({
    brand: 'Table Co',
    description: '',
    questions: [],
    competitors: [],
  });

  expect(value('Brand name')).toBe('Table Co');
  expect(value(DESCRIPTION)).toBe('');
  expect(questions()).toEqual(['']);
  expect(rivals()).toEqual([]);
});

it('keeps what the customer changed, where it was, when another website is read', async () => {
  show();
  await website('post0.ai');
  await act(async () => press(FILL));
  type('Brand name', 'Post0');
  type('Question 2', 'What is the cheapest reel scheduler?');
  press('Add a question');
  type('Question 3', 'My own question?');
  type('Rival 2 name', 'Later Labs');

  await fillFromAnother();

  expect(value('Brand name')).toBe('Post0');
  expect(value(DESCRIPTION)).toBe(OTHER_SETUP.description);
  expect(questions()).toEqual([
    OTHER_SETUP.questions[0],
    'What is the cheapest reel scheduler?',
    'My own question?',
    OTHER_SETUP.questions[1],
  ]);
  expect(rivals()).toEqual(['OpenTable', 'Later Labs', 'Resy']);
});

it('changes no letter of a question the customer wrote', async () => {
  show();
  await website('post0.ai');
  await byHand();
  type('Question 1', '  My question?  ');
  press('Add a question');
  type('Question 2', 'MY QUESTION?');
  await act(async () => press(FILL));

  expect(questions()).toEqual([
    '  My question?  ',
    'MY QUESTION?',
    BEST,
    CHEAP,
  ]);
});

it('says nothing was filled in when all of it is typed already', async () => {
  show();
  await website('post0.ai');
  await byHand();
  type('Brand name', 'Mine');
  press('Suggest questions');
  type(DESCRIPTION, 'What I wrote about my product.');
  type('Question 1', BEST);
  press('Add a rival');
  type('Rival 1 name', 'Hootsuite');
  state.setup = () => reply({ ...SETUP, questions: [BEST] }, 201);
  await act(async () => press(FILL));

  expect(
    screen.getByText(
      'Nothing was filled in, you have typed it all already. Clear a field to fill it again.'
    )
  ).toBeTruthy();
  expect(screen.queryByText(FILLED)).toBeNull();
  expect(questions()).toEqual([BEST]);
});

it('keeps a fill that lands while questions are being written', async () => {
  let written!: () => void;
  state.questions = () =>
    new Promise(
      (resolve) =>
        (written = () =>
          resolve(reply({ questions: ['Which tool plans a week?'] }, 201)))
    );
  show();
  await website('post0.ai');
  await byHand();
  type('Brand name', 'Post0');
  press('Suggest questions');
  type(DESCRIPTION, 'Schedules posts for shops.');
  press('Write 5 questions');
  await act(async () => press(FILL));
  await act(async () => written());

  expect(questions()).toEqual([BEST, CHEAP, 'Which tool plans a week?']);
});

const leaveAndReturn = async () => {
  press('Keyword ideas');
  press('AI search');
  await screen.findByRole('button', { name: FILL });
};

it('is still reading after a look at another tab, and says how it went', async () => {
  const finish = heldSetup();
  show();
  await website('post0.ai');
  press(FILL);
  await leaveAndReturn();

  expect(screen.getByText(READING)).toBeTruthy();
  press(FILL);
  expect(posted('/seo/setup')).toHaveLength(1);

  await finish();
  expect(screen.getByText(FILLED)).toBeTruthy();
  expect(value('Brand name')).toBe('Post0 Inc');
  expect(value(DESCRIPTION)).toBe(SETUP.description);
});

it('says how a reading went that ended while another tab was open', async () => {
  const finish = heldSetup();
  show();
  await website('post0.ai');
  press(FILL);
  press('Keyword ideas');
  await finish();
  press('AI search');

  expect(await screen.findByText(FILLED)).toBeTruthy();
  expect(value(DESCRIPTION)).toBe(SETUP.description);
});

it('says why a reading failed after a look at another tab', async () => {
  state.setup = () => reply({}, 422);
  show();
  await website('post0.ai');
  await act(async () => press(FILL));
  await leaveAndReturn();

  expect(
    screen.getByText(
      'We could not read that website. You can still fill in the form yourself.'
    )
  ).toBeTruthy();
});

it('drops the note about the fill once a check is started', async () => {
  show();
  await website('post0.ai');
  press(FILL);
  await screen.findByText(FILLED);
  await act(async () => press('Start check'));
  await act(async () => press('All checks'));

  expect(await screen.findByRole('button', { name: FILL })).toBeTruthy();
  expect(screen.queryByText(FILLED)).toBeNull();
});

it('wants a website before it reads one', async () => {
  show();
  await website('not a website');
  press(FILL);

  expect(screen.getByText('Write a website like example.com.')).toBeTruthy();
  expect(posted('/seo/setup')).toEqual([]);
});

it.each([
  [
    422,
    'We could not read that website. You can still fill in the form yourself.',
  ],
  [429, 'You filled in from a website a lot today. Try again tomorrow.'],
  [
    503,
    'We cannot fill in from a website right now. You can still fill in the form yourself.',
  ],
  [500, 'We could not fill in the form. Try again, or fill it in yourself.'],
])('says why nothing was filled in after a %s', async (status, message) => {
  state.setup = () =>
    reply(
      {
        message:
          status === 429
            ? 'You filled in from a website a lot today. Try again tomorrow.'
            : 'internal words',
      },
      status
    );
  show();
  await website('post0.ai');
  press(FILL);

  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByText('internal words')).toBeNull();
  expect(screen.queryByText(FILLED)).toBeNull();
  await byHand();
  expect(value('Brand name')).toBe('');
});

it('says so when the website said nothing to fill in', async () => {
  state.setup = () =>
    reply({ brand: '', description: '', questions: [], competitors: [] }, 201);
  show();
  await website('post0.ai');
  press(FILL);

  expect(
    await screen.findByText(
      'We found nothing there to fill in. You can still fill in the form yourself.'
    )
  ).toBeTruthy();
});

it('reads the website once while a reading is under way', async () => {
  const finish = heldSetup();
  show();
  await website('post0.ai');
  press(FILL);
  // a key press reaches a button that no longer takes the pointer
  press(FILL);
  expect(posted('/seo/setup')).toHaveLength(1);
  await finish();
});

const CHECK_SITE = 'Check my site';
const siteTab = async () => {
  press('Site check');
  await screen.findByRole('button', { name: CHECK_SITE });
};
const lastChecked = () =>
  overview({
    checks: [
      {
        id: 'c1',
        ...BRAND,
        status: 'done',
        createdAt: '2026-12-26T06:00:00.000Z',
        named: 1,
        answered: 4,
      },
    ],
  });
const checkSite = async (address: string) => {
  await siteTab();
  type('Website', address);
  press(CHECK_SITE);
};

it("offers the site check as a fourth tab, with the last check's website", async () => {
  state.overview = lastChecked();
  show();
  await siteTab();

  expect(nav.last()).toBe('/seo?tab=site');
  await vi.waitFor(() => expect(value('Website')).toBe(BRAND.domain));
  expect(
    screen.getByText(
      'Free. We check your home page and keep the result for two minutes.'
    )
  ).toBeTruthy();
  // looking is not asking
  expect(posted('/seo/site')).toEqual([]);

  // what the customer typed stays, even when that is nothing
  type('Website', '');
  press('AI search');
  await siteTab();
  expect(value('Website')).toBe('');
});

it('brings the open tab into view where the tabs scroll sideways', async () => {
  const shown: (string | null)[] = [];
  // jsdom has no layout, so it has no scrollIntoView
  Element.prototype.scrollIntoView = function (this: Element) {
    shown.push(this.textContent);
  };
  try {
    show();
    await siteTab();

    expect(shown.at(-1)).toBe('Site check');
  } finally {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  }
});

it("shows the shared checker's result, with a stranger's words as text", async () => {
  const { container } = show();
  await checkSite('tomandjerry.com');

  expect(
    await screen.findByRole('heading', { name: SITE.verdict })
  ).toBeTruthy();
  expect(posted('/seo/site')).toEqual([{ domain: 'tomandjerry.com' }]);
  expect(screen.getByText('52')).toBeTruthy();
  expect(screen.getByText(SITE.checks[0].found)).toBeTruthy();
  expect(screen.getByText('What to fix')).toBeTruthy();
  expect(screen.getByText('What AI reads without JavaScript')).toBeTruthy();
  expect(screen.getByText(SITE.seen.title!)).toBeTruthy();
  expect(screen.getByText(SITE.seen.text)).toBeTruthy();
  expect(screen.getByText(SITE.checks[1].label)).toBeTruthy();
  expect(container.querySelectorAll('a, img, script')).toHaveLength(0);
});

it('checks on Enter too', async () => {
  show();
  await siteTab();
  type('Website', 'tomandjerry.com');
  fireEvent.submit(screen.getByLabelText('Website').closest('form')!);

  expect(
    await screen.findByRole('heading', { name: SITE.verdict })
  ).toBeTruthy();
});

it('wants a website before it checks one', async () => {
  show();
  await checkSite('not a website');

  expect(screen.getByText('Write a website like example.com.')).toBeTruthy();
  expect(posted('/seo/site')).toEqual([]);
});

it.each([
  [
    422,
    'We could not reach nowhere.com. Check the spelling, or try again in a minute.',
    'We could not reach nowhere.com. Check the spelling, or try again in a minute.',
  ],
  [
    429,
    'This site was checked many times in the last hour. Try again later.',
    'This site was checked many times in the last hour. Try again later.',
  ],
  [
    500,
    'Internal server error',
    'We could not check this website. Please try again.',
  ],
])('says why there is no result after a %s', async (status, sent, shown) => {
  state.site = () => reply({ message: sent }, status);
  show();
  await checkSite('nowhere.com');

  expect((await screen.findByRole('alert')).textContent).toBe(shown);
  expect(screen.queryByText('What AI reads without JavaScript')).toBeNull();
});

it('says it is reading, and asks once however often it is pressed', async () => {
  let finish!: () => void;
  state.site = () =>
    new Promise((resolve) => (finish = () => resolve(reply(SITE, 201))));
  show();
  await checkSite('tomandjerry.com');
  press(CHECK_SITE);
  fireEvent.submit(screen.getByLabelText('Website').closest('form')!);

  expect(
    screen.getAllByText(
      'Reading tomandjerry.com. This can take up to half a minute.'
    ).length
  ).toBeGreaterThan(0);
  expect(posted('/seo/site')).toHaveLength(1);
  await act(async () => finish());
  expect(screen.getByRole('heading', { name: SITE.verdict })).toBeTruthy();
});

it('keeps the result over a look at another tab, and checks again when asked', async () => {
  show();
  await checkSite('tomandjerry.com');
  await screen.findByRole('heading', { name: SITE.verdict });

  press('Keyword ideas');
  await siteTab();
  expect(screen.getByRole('heading', { name: SITE.verdict })).toBeTruthy();
  expect(value('Website')).toBe('tomandjerry.com');
  expect(posted('/seo/site')).toHaveLength(1);

  state.site = () => reply({ ...SITE, verdict: 'AI can read it.' }, 201);
  press('Check again');
  expect(
    await screen.findByRole('heading', { name: 'AI can read it.' })
  ).toBeTruthy();
  expect(posted('/seo/site')).toHaveLength(2);
});

const heading = (name: string) => screen.findByRole('heading', { name });
const saying = (verdict: string) => () => reply({ ...SITE, verdict }, 201);
const checkAnother = (address: string) => {
  type('Website', address);
  press(CHECK_SITE);
};

it('asks the server on every press, also about a website checked before', async () => {
  show();
  state.site = saying('First look at one.');
  await checkSite('one.com');
  await heading('First look at one.');

  state.site = saying('A look at two.');
  checkAnother('two.com');
  await heading('A look at two.');

  state.site = saying('Second look at one.');
  checkAnother('one.com');

  expect(await heading('Second look at one.')).toBeTruthy();
  expect(posted('/seo/site')).toEqual([
    { domain: 'one.com' },
    { domain: 'two.com' },
    { domain: 'one.com' },
  ]);
});

it('asks again about a website whose last check failed', async () => {
  show();
  await checkSite('one.com');
  await heading(SITE.verdict);
  state.site = () => reply({ message: 'We could not reach one.com.' }, 422);
  press('Check again');
  await screen.findByRole('alert');
  state.site = saying('A look at two.');
  checkAnother('two.com');
  await heading('A look at two.');

  state.site = saying('One is back.');
  checkAnother('one.com');

  expect(await heading('One is back.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(posted('/seo/site')).toHaveLength(4);
});

it('does not ask by itself when the tab is opened again after an error', async () => {
  show();
  state.site = () => reply({ message: 'We could not reach one.com.' }, 422);
  await checkSite('one.com');
  await screen.findByRole('alert');

  press('Keyword ideas');
  await siteTab();
  await act(async () => {});

  expect(posted('/seo/site')).toHaveLength(1);
  expect(screen.getByRole('alert').textContent).toBe(
    'We could not reach one.com.'
  );
});

it('gives the day of a result that is not from today', async () => {
  const old = '2026-12-20T09:05:00.000Z';
  const checkedAt = () => screen.getByText(/^Checked at /).textContent;
  state.site = () => reply({ ...SITE, checkedAt: old }, 201);
  show();
  await checkSite('one.com');
  await heading(SITE.verdict);
  expect(checkedAt()).toContain(`${seoDate(old)}, `);

  const now = new Date().toISOString();
  state.site = () => reply({ ...SITE, checkedAt: now }, 201);
  await act(async () => press('Check again'));

  expect(checkedAt()).not.toContain(seoDate(old));
  expect(checkedAt()).not.toContain(seoDate(now));
});

const TODOS: SeoTodo[] = [
  {
    id: '1',
    kind: 'video',
    title: 'Make a video about price',
    why: 'AI named Buffer instead of you.',
    question: CHEAP,
  },
  {
    id: '2',
    kind: 'post',
    title: 'Write a post about price',
    why: 'Later was named for this question.',
    question: CHEAP,
  },
  {
    id: '3',
    kind: 'page',
    title: 'Add a page about price',
    why: 'This question has no answer that names you.',
    question: CHEAP,
  },
  {
    id: '4',
    kind: 'community',
    title: 'Answer this question on reddit.com',
    why: 'An answer used reddit.com and named Buffer.',
    question: CHEAP,
    domain: 'reddit.com',
  },
  {
    id: '5',
    kind: 'site',
    title: 'Check that AI can read your website',
    why: 'One answer used no page of yours.',
  },
  {
    id: '6',
    kind: 'listing',
    title: 'Ask to be added to tomandjerry.com',
    why: 'Answers used tomandjerry.com.',
    domain: 'tomandjerry.com',
  },
];

const listed = async (todos = TODOS) => {
  state.todos = () => reply({ todos, making: false });
  await openCheck();
  return within(
    (await screen.findByText('What to do next')).closest('section')!
  );
};

const asked = () =>
  api.request.mock.calls.filter(([path]) => path.endsWith('/todos')).length;

it('adds what to do next under the summary, each with why', async () => {
  const list = await listed();

  // it arrives after the page, so what is already being read stays put
  const inOrder = [
    screen.getByText(SCORE),
    screen.getByText('What to do next'),
    screen.getByText('Who AI recommends'),
    screen.getByText('By assistant'),
  ];
  inOrder
    .slice(1)
    .forEach((later, at) =>
      expect(
        inOrder[at].compareDocumentPosition(later) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    );
  const more = list.getByText('More to do').closest('details')!;
  expect(more.open).toBe(false);
  expect(more.querySelectorAll('li')).toHaveLength(3);
  expect(list.getAllByRole('listitem', { hidden: true })).toHaveLength(6);
  for (const todo of TODOS) {
    expect(list.getByText(todo.title)).toBeTruthy();
    expect(list.getByText(todo.why)).toBeTruthy();
  }
});

it('starts each action from the question or site it is about', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  const list = await listed();

  const video = list.getByRole('link', { name: `Make a video: ${CHEAP}` });
  const address = new URL(video.getAttribute('href')!, 'https://post0.test');
  expect(address.pathname).toBe('/create');
  expect(address.searchParams.get('idea')).toBe(IDEA);

  fireEvent.click(list.getByRole('button', { name: `Write a post: ${CHEAP}` }));
  expect(api.compose).toHaveBeenCalledWith([{ content: CHEAP }]);

  await act(async () => {
    fireEvent.click(
      list.getByRole('button', { name: `Copy question: ${CHEAP}` })
    );
  });
  expect(writeText).toHaveBeenCalledWith(CHEAP);

  for (const [name, url] of [
    [`Open reddit.com: ${CHEAP}`, 'https://reddit.com/r/scheduling'],
    ['Open tomandjerry.com', 'https://tomandjerry.com/guide'],
  ]) {
    const site = list.getByRole('link', { name });
    expect(site.getAttribute('href')).toBe(url);
    expect(site.getAttribute('rel')).toBe('noopener noreferrer nofollow');
  }

  fireEvent.click(list.getByRole('button', { name: 'Check my site' }));
  expect(nav.last()).toBe('/seo?tab=site');
});

it.each([
  [
    'the page cited for it',
    'https://reddit.com/r/cheap',
    'https://reddit.com/r/cheap',
  ],
  [
    'no address that is not a web one',
    'javascript:alert(1)',
    'https://reddit.com',
  ],
])('opens, for a question to answer on a site, %s', async (_, url, href) => {
  state.checks.c1 = checked([
    answer('a1', BEST, 'chatgpt', 'answered', {
      answer: 'Buffer.',
      citations: [cited('javascript:void(0)', null, 'reddit.com')],
    }),
    answer('a2', CHEAP, 'chatgpt', 'answered', {
      answer: 'Buffer.',
      citations: [cited(url, null, 'reddit.com')],
    }),
  ]);
  state.todos = () => reply({ todos: [TODOS[3]], making: false });
  nav.push('/seo?result=c1');
  show();

  const link = await screen.findByRole('link', {
    name: `Open reddit.com: ${CHEAP}`,
  });
  expect(link.getAttribute('href')).toBe(href);
});

it('offers a post instead of a video where Create is switched off', async () => {
  api.createEnabled = false;
  const list = await listed([TODOS[0]]);

  expect(list.queryByRole('link')).toBeNull();
  expect(
    list.getByRole('button', { name: `Write a post: ${CHEAP}` })
  ).toBeTruthy();
});

it.each([
  ['is not made', () => reply({ todos: null, making: false })],
  ['is empty', () => reply({ todos: [], making: false })],
  ['cannot be read', () => reply({}, 500)],
])('shows the result as before while the list %s', async (_, todos) => {
  state.todos = todos;
  await openCheck();
  await act(async () => {});

  expect(screen.queryByText('What to do next')).toBeNull();
  expect(screen.getByText('Who AI recommends')).toBeTruthy();
});

it('asks again while the list is being made', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  state.todos = () => reply({ todos: null, making: true });
  await openCheck();
  await act(async () => {});
  state.todos = () => reply({ todos: TODOS, making: false });

  await act(() => vi.advanceTimersByTimeAsync(5000));

  expect(screen.getByText('What to do next')).toBeTruthy();
  const times = asked();
  await act(() => vi.advanceTimersByTimeAsync(30000));
  expect(asked()).toBe(times);
});

it.each([
  ['a try fails', () => reply({}, 500), 5_000],
  [
    'two minutes pass with no list',
    () => reply({ todos: null, making: true }),
    3 * 60_000,
  ],
])('stops asking once %s', async (_, then, wait) => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  state.todos = () => reply({ todos: null, making: true });
  await openCheck();
  await act(async () => {});
  state.todos = then;
  await act(() => vi.advanceTimersByTimeAsync(wait));
  const times = asked();

  await act(() => vi.advanceTimersByTimeAsync(60_000));

  expect(times).toBeGreaterThan(1);
  expect(asked()).toBe(times);
});

it('asks for no list while the check is running', async () => {
  state.checks.c1 = running;
  nav.push('/seo?result=c1');
  show();
  await screen.findByRole('progressbar');

  expect(asked()).toBe(0);
});
