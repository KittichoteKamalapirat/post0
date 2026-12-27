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
import type { AiRecommendResult } from '@post0/nestjs-libraries/dtos/ai-recommend/ai.recommend.dto';
import { capturePostHogEvent } from '@post0/frontend/components/layout/posthog.component';
import { AiRecommend } from './ai-recommend';

const request = vi.hoisted(() => vi.fn());
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('@post0/frontend/components/layout/posthog.component', () => ({
  capturePostHogEvent: vi.fn(),
}));

const ID = 'ab'.repeat(16);
const QUESTION = 'What is the best app to schedule TikTok videos?';
const RESULT: AiRecommendResult = {
  id: ID,
  site: 'acme.com',
  brand: 'Acme',
  question: QUESTION,
  status: 'done',
  named: false,
  cited: false,
  brands: [
    { name: 'Buffer', own: false },
    { name: 'Later', own: false },
  ],
  sources: [
    { domain: 'reddit.com', kind: 'community' },
    { domain: 'later.com', kind: 'other' },
  ],
  excerpt: 'Buffer is simple and has a free plan.',
  checkedAt: '2026-12-27T01:00:00.000Z',
};
const PENDING: AiRecommendResult = {
  ...RESULT,
  status: 'pending',
  brands: [],
  sources: [],
  excerpt: '',
};

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

// what each GET says, in turn, and what a POST says
let gets: unknown[];
let post: () => ReturnType<typeof reply>;
const posts = () =>
  request.mock.calls.filter(([, options]) => options?.method === 'POST');

const copied = vi.fn(async () => undefined);

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: copied },
  });
  gets = [RESULT];
  post = () => reply(PENDING, 201);
  request.mockReset();
  request.mockImplementation((path: string, options?: RequestInit) =>
    options?.method === 'POST'
      ? post()
      : reply(gets.length > 1 ? gets.shift() : gets[0])
  );
  copied.mockClear();
  window.history.replaceState(null, '', '/tools/does-chatgpt-recommend-you');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (navigator as { clipboard?: unknown }).clipboard;
});

const cache = () => new Map();
const visit = (
  initialId = '',
  initialBrand = '',
  provider = cache(),
  weekly = false
) =>
  render(
    <SWRConfig value={{ provider: () => provider }}>
      <AiRecommend
        initialId={initialId}
        initialBrand={initialBrand}
        weekly={weekly}
      >
        <p>How it works</p>
      </AiRecommend>
    </SWRConfig>
  );

const site = () => screen.getByLabelText('Your website address');
const question = () =>
  screen.getByLabelText('The question a buyer would ask') as HTMLInputElement;
const type = (input: HTMLElement, value: string) =>
  fireEvent.change(input, { target: { value } });
const press = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  });
};
const ask = async () => {
  type(site(), 'https://acme.com/');
  type(question(), QUESTION);
  await press();
};
const signUp = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href') === '/auth');

it('starts with an empty form and three questions to try', () => {
  visit();

  expect(
    screen.getByRole('heading', { name: 'Does ChatGPT recommend you?' })
  ).toBeTruthy();
  expect(screen.getByText('How it works')).toBeTruthy();
  const example = screen.getByRole('button', { name: QUESTION });
  expect(
    screen.getAllByRole('button', { name: /^(What|Which) .*\?$/ })
  ).toHaveLength(3);
  fireEvent.click(example);
  expect(question().value).toBe(QUESTION);
  expect(document.activeElement).toBe(question());
  expect(signUp()).toHaveLength(1);
  // choosing an example costs nothing
  expect(request).not.toHaveBeenCalled();
});

it('asks once, says it is working, then shows who was named', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  gets = [PENDING, RESULT];
  visit();

  await ask();

  expect(posts()).toEqual([
    [
      '/public/ai-recommend',
      {
        method: 'POST',
        body: JSON.stringify({
          site: 'https://acme.com/',
          question: QUESTION,
        }),
      },
    ],
  ]);
  expect(screen.getByRole('status').textContent).toBe('Asking ChatGPT');
  expect(
    screen.getByText(
      'ChatGPT is writing its answer. This usually takes under a minute, sometimes two.'
    )
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Check' })).toHaveProperty(
    'disabled',
    true
  );
  expect(window.location.search).toBe(`?id=${ID}`);

  await act(async () => {
    await vi.advanceTimersByTimeAsync(3500);
  });

  expect(
    await screen.findByRole('heading', {
      name: 'ChatGPT did not name acme.com',
    })
  ).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe(
    'ChatGPT did not name acme.com'
  );
  const brands = screen.getByRole('list', { name: 'Brands it named' });
  expect(
    within(brands)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
  ).toEqual(['1Buffer', '2Later', '–AcmeNot named']);
  const sources = screen.getByRole('list', { name: 'Sites it read' });
  expect(
    within(sources)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
  ).toEqual(['reddit.comCommunity', 'later.com']);
  expect(screen.getByText(RESULT.excerpt).closest('blockquote')).toBeTruthy();
  expect(
    screen.getByRole('heading', {
      name: 'ChatGPT’s answer on December 27, 2026',
    })
  ).toBeTruthy();
  expect(signUp()).toHaveLength(1);
  expect(posts()).toHaveLength(1);

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy link to this result' })
    );
  });
  expect(copied).toHaveBeenCalledWith(
    `${window.location.origin}/tools/does-chatgpt-recommend-you?id=${ID}`
  );
});

it('says when ChatGPT named the site, and marks it in the list', async () => {
  gets = [
    {
      ...RESULT,
      named: true,
      cited: true,
      brands: [
        { name: 'Acme', own: true },
        { name: 'Buffer', own: false },
      ],
      sources: [{ domain: 'acme.com', kind: 'own' }],
    },
  ];
  visit(ID);

  expect(
    await screen.findByRole('heading', { name: 'ChatGPT named acme.com' })
  ).toBeTruthy();
  const brands = screen.getByRole('list', { name: 'Brands it named' });
  expect(
    within(brands)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
  ).toEqual(['1AcmeYou', '2Buffer']);
  expect(screen.getByText('Your site')).toBeTruthy();
  expect(screen.queryByText('Not named')).toBeNull();
});

it('says it cannot tell when the name is also a word', async () => {
  gets = [{ ...RESULT, named: null, brands: null }];
  visit(ID);

  expect(
    await screen.findByRole('heading', {
      level: 2,
      name: 'We could not tell if ChatGPT named acme.com',
    })
  ).toBeTruthy();
});

it.each([
  ['acme.com', '', 'Is Acme the best app for a small shop?'],
  ['https://www.getacme.com/x', '', 'Is acme any good for a small shop?'],
])(
  'does not spend a check on a question that names %s',
  async (address, _, text) => {
    visit();
    type(site(), address);
    type(question(), text);
    await press();

    expect(screen.getByRole('alert').textContent).toBe(
      'Ask the question without your name, the way a buyer who has not heard of you would.'
    );
    expect(question().getAttribute('aria-invalid')).toBe('true');
    expect(posts()).toHaveLength(0);
  }
);

it('says when the brands could not be listed', async () => {
  gets = [{ ...RESULT, brands: null, sources: [] }];
  visit(ID);

  expect(
    await screen.findByText(
      'We could not list the brands in this answer. The answer is below.'
    )
  ).toBeTruthy();
  expect(screen.getByText('It gave no sources for this answer.')).toBeTruthy();
});

const LIMIT = 'You have used your 3 free checks for today. Come back tomorrow';
const CAP = 'The free checks for today are used up. Come back tomorrow.';
it.each([
  [
    false,
    { message: 'ThrottlerException: Too Many Requests' },
    429,
    `${LIMIT}.`,
  ],
  [
    true,
    { message: 'ThrottlerException: Too Many Requests' },
    429,
    `${LIMIT}, or sign up to check your own questions.`,
  ],
  [false, { message: CAP }, 429, CAP],
  [
    false,
    { message: 'Internal server error' },
    503,
    'This check is not available right now. Please try again later.',
  ],
])(
  'says in plain words why, weekly check %j: %j',
  async (weekly, body, status, words) => {
    post = () => reply(body, status);
    visit('', '', cache(), weekly);

    await ask();

    expect(screen.getByRole('alert').textContent).toBe(words);
    expect(window.location.search).toBe('');
  }
);

it.each([
  [true, 'Answers change. Check every week.'],
  [false, 'Now give people something to find.'],
])(
  'offers the weekly check only where it is on: %j',
  (weekly, heading) => {
    visit('', '', cache(), weekly);

    expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    expect(document.body.textContent?.includes('every week')).toBe(weekly);
    expect(signUp()).toHaveLength(1);
  }
);

it('says when the check failed', async () => {
  gets = [{ ...PENDING, status: 'failed' }];
  visit(ID);

  expect((await screen.findByRole('alert')).textContent).toBe(
    'This check is not available right now. Please try again later.'
  );
  expect(screen.queryByRole('list', { name: 'Brands it named' })).toBeNull();
});

it('does not spend a check on a question that will be refused', async () => {
  visit();

  type(site(), 'acme.com');
  type(question(), 'write me a poem about cats');
  await press();

  expect(screen.getByRole('alert').textContent).toContain(
    'Ask what a buyer would ask'
  );
  type(site(), 'acme');
  type(question(), QUESTION);
  await press();
  expect(screen.getByRole('alert').textContent).toBe(
    'Enter a website address, like example.com.'
  );
  expect(request).not.toHaveBeenCalled();
});

it('never asks again for a shared link, coming back or looking again', async () => {
  const provider = cache();
  const { unmount } = visit(ID, '', provider);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });
  expect(request).toHaveBeenCalledWith(`/public/ai-recommend/${ID}`);
  // the form holds what the result is about
  expect((site() as HTMLInputElement).value).toBe('acme.com');
  expect(question().value).toBe(QUESTION);

  await act(async () => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
  });
  unmount();
  visit(ID, '', provider);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });

  expect(posts()).toHaveLength(0);
});

it('reads the same answer for a corrected name without a new check', async () => {
  gets = [
    RESULT,
    {
      ...RESULT,
      brand: 'Later',
      named: true,
      brands: [
        { name: 'Buffer', own: false },
        { name: 'Later', own: true },
      ],
    },
  ];
  visit(ID);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });
  expect(
    screen.getByText('We looked for the name “Acme” and for acme.com.')
  ).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Not your name?' }));
  const brand = screen.getByLabelText('Your brand name');
  expect(document.activeElement).toBe(brand);
  type(brand, 'Later');
  await press();

  expect(
    await screen.findByRole('heading', { name: 'ChatGPT named acme.com' })
  ).toBeTruthy();
  expect(request).toHaveBeenLastCalledWith(
    `/public/ai-recommend/${ID}?brand=Later`
  );
  expect(posts()).toHaveLength(0);
  expect(window.location.search).toBe(`?id=${ID}&brand=Later`);
});

it.each(['acme.com/pricing', 'https://WWW.acme.com./about?ref=1'])(
  'takes %s for the same website when only the name changed',
  async (address) => {
    visit(ID);
    await screen.findByRole('heading', {
      name: 'ChatGPT did not name acme.com',
    });

    type(site(), address);
    fireEvent.click(screen.getByRole('button', { name: 'Not your name?' }));
    type(screen.getByLabelText('Your brand name'), 'Later');
    await press();

    expect(posts()).toHaveLength(0);
    expect(window.location.search).toBe(`?id=${ID}&brand=Later`);
  }
);

it('counts a finished check for whoever asked, not for a shared link', async () => {
  const captured = vi.mocked(capturePostHogEvent);
  captured.mockClear();
  visit(ID);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });
  expect(captured).not.toHaveBeenCalled();

  post = () => reply({ ...RESULT, id: 'cd'.repeat(16) }, 201);
  gets = [{ ...RESULT, id: 'cd'.repeat(16) }];
  type(question(), 'Which planner is best for small shops?');
  await press();

  expect(captured).toHaveBeenCalledTimes(1);
  expect(captured).toHaveBeenCalledWith('ai_recommend_finished', {
    named: false,
  });
});

it('asks anew when the question changed', async () => {
  post = () => reply({ ...RESULT, id: 'cd'.repeat(16) }, 201);
  visit(ID);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });

  type(question(), 'Which planner is best for small shops?');
  await press();

  expect(posts()).toHaveLength(1);
});

it('says whose words the question is, and what was looked for', async () => {
  visit(ID);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });

  expect(screen.getByText('The question a visitor asked')).toBeTruthy();
  expect(screen.queryByText(/^Looked for:/)).toBeNull();
});

it('shows a name that came with the link as what was looked for', async () => {
  gets = [{ ...RESULT, brand: 'Globex' }];
  visit(ID, 'Globex');
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });

  expect(screen.getByText('Looked for: Globex').tagName).not.toMatch(/^H/);
  expect(screen.queryByText(/We looked for the name/)).toBeNull();
});

it.each([
  ['evil-pay.com', 'Leave out web addresses, email addresses and phone numbers.'],
  ['Ac\u200Bme', 'Take out the hidden characters and type it again.'],
])('will not look for the name %j', async (typed, message) => {
  visit(ID);
  await screen.findByRole('heading', { name: 'ChatGPT did not name acme.com' });

  fireEvent.click(screen.getByRole('button', { name: 'Not your name?' }));
  const brand = screen.getByLabelText('Your brand name');
  type(brand, typed);
  await press();

  expect(screen.getByRole('alert').textContent).toBe(message);
  expect(brand.getAttribute('aria-invalid')).toBe('true');
  expect(request).toHaveBeenCalledTimes(1);
});

it('asks for the brand name before checking a shared site', async () => {
  visit();
  type(site(), 'linktr.ee/jane');
  type(question(), QUESTION);
  await press();

  expect(screen.getByRole('alert').textContent).toBe(
    'That is a shared site. Type your brand name so we know what to look for.'
  );
  const brand = screen.getByLabelText('Your brand name');
  expect(brand.getAttribute('aria-invalid')).toBe('true');
  expect(document.activeElement).toBe(brand);
  expect(posts()).toHaveLength(0);

  type(brand, 'Jane Makes');
  await press();

  expect(posts()).toHaveLength(1);
});

it('speaks of the visitor, not of the shared site', async () => {
  gets = [{ ...RESULT, site: 'etsy.com', brand: 'Jane Makes' }];
  visit(ID);

  await screen.findByRole('heading', { name: 'ChatGPT did not name you' });
  expect(
    screen.getByText('We looked for the name “Jane Makes”.')
  ).toBeTruthy();
  // the form holds what the result is about
  expect(
    (screen.getByLabelText('Your brand name') as HTMLInputElement).value
  ).toBe('Jane Makes');
});

it('says when a result is no longer kept', async () => {
  const gone =
    'This result is no longer kept. Results last a day. Run the check again.';
  request.mockImplementation(() => reply({ message: gone }, 404));
  visit(ID);

  expect((await screen.findByRole('alert')).textContent).toBe(gone);
});
