import { afterEach, expect, it, vi } from 'vitest';
import Page from '../../app/(app)/tools/does-chatgpt-recommend-you/page';
import sitemap from '../../app/sitemap';
import { post0SearchIndex } from './post0-agents';
import { post0LlmsText } from './post0-llms';
import { AiRecommend } from './ai-recommend';
import { post0LiveTools, POST0_TOOLS } from './post0-tools';

vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
}));

afterEach(() => vi.unstubAllEnvs());

const SLUG = 'does-chatgpt-recommend-you';
const page = () => Page({ searchParams: Promise.resolve({}) });
const listed = () =>
  [
    post0LiveTools().map((tool) => tool.slug),
    sitemap().map((entry) => entry.url),
    post0SearchIndex().map((entry) => entry.url),
    [post0LlmsText()],
  ].map((list) => list.join('\n').includes(SLUG));

it.each(['', 'false', '1'])(
  'is nowhere to be found when the switch is %j',
  async (value) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', value);

    await expect(page()).rejects.toThrow('NOT_FOUND');
    expect(listed()).toEqual([false, false, false, false]);
    // the other tools stay where they are
    expect(post0LiveTools()).toHaveLength(POST0_TOOLS.length - 1);
  }
);

it('is served and listed when the switch is on', async () => {
  vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');

  await expect(page()).resolves.toBeTruthy();
  expect(listed()).toEqual([true, true, true, true]);
  expect(post0LiveTools()).toEqual(POST0_TOOLS);
});

const form = async () =>
  [(await page()).props.children]
    .flat()
    .find((child) => child.type === AiRecommend).props;

it.each([
  [undefined, false],
  ['false', false],
  ['true', true],
])(
  'offers the weekly check when its own switch is %j: %j',
  async (value, weekly) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');
    vi.stubEnv('POST0_SEO_ENABLED', value as string);

    expect((await form()).weekly).toBe(weekly);
  }
);
