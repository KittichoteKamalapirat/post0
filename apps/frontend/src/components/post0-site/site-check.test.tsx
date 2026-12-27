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
import type { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
import { POST0_SITE } from './post0-site.config';
import { SiteCheck } from './site-check';

const request = vi.hoisted(() => vi.fn());
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('@post0/frontend/components/layout/posthog.component', () => ({
  capturePostHogEvent: vi.fn(),
}));

const RESULT: SiteCheckResult = {
  url: 'https://acme.com/',
  host: 'acme.com',
  checkedAt: '2026-12-27T01:00:00.000Z',
  score: 59,
  verdict: 'acme.com asks ChatGPT to stay out.',
  prompt: 'Make https://acme.com/ easier for AI assistants to read.',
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
      id: 'text',
      label: 'The text is there without JavaScript',
      status: 'pass',
      points: 35,
      max: 35,
      found: 'AI can read 1,200 words without running any code.',
    },
  ],
  extras: [
    { id: 'llms', label: 'llms.txt', on: false, found: 'You have none.' },
  ],
  seen: {
    title: 'Acme, the post planner',
    description: 'Plans posts for small shops.',
    heading: 'Schedule every post',
    words: 1200,
    text: 'Acme schedules your posts.',
  },
};

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

const copied = vi.fn(async () => undefined);

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: copied },
  });
  request.mockReset();
  copied.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (navigator as { clipboard?: unknown }).clipboard;
});

const visit = () =>
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <SiteCheck initialSite="acme.com" />
    </SWRConfig>
  );

it('shows a visitor the score, the checks and a link to the result', async () => {
  request.mockImplementation(() => reply(RESULT));
  visit();

  expect(
    await screen.findByRole('heading', { name: RESULT.verdict })
  ).toBeTruthy();
  // the name of the site has the color of its score
  expect(
    within(screen.getByRole('heading', { name: RESULT.verdict })).getByText(
      'acme.com'
    ).className
  ).toBe('text-post0-score-weak');
  expect(request).toHaveBeenCalledWith('/public/site-check?url=acme.com');
  expect(screen.getByText('59')).toBeTruthy();
  expect(screen.getByText('100')).toBeTruthy();
  expect(screen.getByText('After 1 fix')).toBeTruthy();
  for (const text of [
    'What to fix',
    'Add these lines to your robots.txt.',
    'All 2 checks',
    'The text is there without JavaScript',
    'Good to know, but not scored',
    'You have none.',
    'What AI reads without JavaScript',
    'Acme, the post planner',
    'Acme schedules your posts.',
  ]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  // once as a fix, once in the list of all checks
  expect(screen.getAllByText('Let every AI assistant in')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy prompt to fix it' })
    );
  });
  expect(copied).toHaveBeenCalledWith(RESULT.prompt);

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy link to this result' })
    );
  });
  expect(copied).toHaveBeenCalledWith(
    `${POST0_SITE.url}/tools/ai-readiness-checker?site=acme.com`
  );
});

it('shows one score and no fixes when there is nothing to fix', async () => {
  request.mockImplementation(() =>
    reply({
      ...RESULT,
      score: 100,
      prompt: null,
      checks: RESULT.checks.slice(1),
    })
  );
  visit();

  expect(await screen.findByText('Good')).toBeTruthy();
  expect(screen.getAllByText('100')).toHaveLength(1);
  expect(screen.queryByText('What to fix')).toBeNull();
  expect(screen.queryByRole('button', { name: /Copy prompt/ })).toBeNull();
});

it('shows a visitor why there is no result', async () => {
  request.mockImplementation(() =>
    reply({ message: 'We could not reach acme.com.' }, 422)
  );
  visit();

  expect((await screen.findByRole('alert')).textContent).toBe(
    'We could not reach acme.com.'
  );
  expect(screen.getByText('Can AI read your website?')).toBeTruthy();
  expect(screen.queryByText('What AI reads without JavaScript')).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Copy link to this result' })
  ).toBeNull();
});
