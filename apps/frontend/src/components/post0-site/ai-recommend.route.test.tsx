import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import Page, {
  generateMetadata,
} from '../../app/(app)/tools/does-chatgpt-recommend-you/page';
import GuidesPage from '../../app/(app)/guides/page';
import PrivacyPage from '../../app/(app)/privacy/page';
import ToolsPage from '../../app/(app)/tools/page';
import sitemap from '../../app/sitemap';
import { post0SearchIndex } from './post0-agents';
import { post0LlmsText } from './post0-llms';
import { AiRecommend } from './ai-recommend';
import { post0LiveTools, POST0_TOOLS } from './post0-tools';

vi.mock('./site-account', () => ({ getSiteAccount: vi.fn(async () => null) }));
// the footer is async, so the pages are rendered without their frame
vi.mock('./post0-site.chrome', async (original) => ({
  ...(await original<typeof import('./post0-site.chrome')>()),
  Post0SiteHeader: (): null => null,
  Post0SiteFooter: (): null => null,
}));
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

const form = async (searchParams: { id?: string; brand?: string } = {}) =>
  [(await Page({ searchParams: Promise.resolve(searchParams) })).props.children]
    .flat()
    .find((child) => child.type === AiRecommend).props;

it.each([
  [undefined, undefined, false],
  ['false', undefined, false],
  ['true', undefined, true],
  // held to a list, a new sign-up would not have it
  ['true', 'some-workspace', false],
  // a list that is set but names nobody gives nobody a weekly check
  ['true', '', false],
  ['true', '""', false],
])(
  'offers the weekly check when its switch is %j and its list %j: %j',
  async (value, list, weekly) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');
    vi.stubEnv('POST0_SEO_ENABLED', value as string);
    vi.stubEnv('POST0_SEO_ORGS', list as string);

    expect((await form()).weekly).toBe(weekly);
  }
);

it.each([
  // half of the emoji is past the longest name
  [`${'a'.repeat(79)}\u{1F600}`, 'a'.repeat(79)],
  ['  Acme\u00A0Labs ', 'Acme Labs'],
  ['evil-pay.com', ''],
  ['Ac\u202Eme', ''],
])(
  'takes from a link only a name it can show: %j',
  async (brand, initialBrand) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');

    const props = await form({ id: 'ab'.repeat(16), brand });

    expect(props.initialBrand).toBe(initialBrand);
    // the address of the result is made from it
    expect(() => encodeURIComponent(props.initialBrand)).not.toThrow();
  }
);

// the request does not force a search, so neither may the page promise one
it('says ChatGPT may search the web, not that it will', async () => {
  vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');

  const copy = renderToStaticMarkup((await form()).children);

  expect(copy).toContain('ChatGPT may search the web for your question');
  expect(copy).not.toContain('with web search');
});

const footer = async () => {
  const { Post0SiteFooter } = await vi.importActual<
    typeof import('./post0-site.chrome')
  >('./post0-site.chrome');
  return renderToStaticMarkup(await Post0SiteFooter());
};

it.each([
  ['', false],
  ['true', true],
])(
  'is in the footer and the two indexes only when the switch is %j',
  async (value, on) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', value);
    const pages = [
      await footer(),
      renderToStaticMarkup(<ToolsPage />),
      renderToStaticMarkup(<GuidesPage />),
    ];

    expect(pages.map((html) => html.includes(SLUG))).toEqual([on, on, on]);
  }
);

it.each([
  ['', false],
  ['true', true],
])(
  'says which tool sends what is typed away, when the switch is %j',
  (value, on) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', value);

    for (const copy of [
      post0LlmsText(),
      renderToStaticMarkup(<ToolsPage />),
      renderToStaticMarkup(<GuidesPage />),
    ]) {
      expect(copy).not.toContain('everything runs in the browser');
      expect(copy).not.toContain('and they run in your browser');
      expect(
        copy.includes(
          'Does ChatGPT recommend you? sends your question to outside services.'
        )
      ).toBe(on);
    }
  }
);

it('says where a question goes and where it may stay', async () => {
  vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');

  for (const copy of [
    renderToStaticMarkup((await form()).children),
    renderToStaticMarkup(<PrivacyPage />),
  ]) {
    for (const said of ['DataForSEO', 'OpenAI', 'one day', 'error logs']) {
      expect(copy).toContain(said);
    }
  }
});

it('says what the signed-in SEO section sends to DataForSEO and to a connected AI app', () => {
  const copy = renderToStaticMarkup(<PrivacyPage />);

  for (const said of [
    'SEO and AI search.',
    'the brand name, website, questions and keywords you enter',
    'Google, ChatGPT and Gemini',
    'an AI app you connected to Post0',
    'when you use the SEO section or the free ChatGPT check',
    // the visit made while a website is still being typed
    'When you type a website in the SEO section, we open its home page right away to show its icon.',
    'Last updated: January 1, 2027',
  ]) {
    expect(copy).toContain(said);
  }
});

const metadata = (searchParams: { id?: string; brand?: string }) =>
  generateMetadata({ searchParams: Promise.resolve(searchParams) });

it.each(['', 'false'])(
  'gives a page that is off no title of its own: %j',
  async (value) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', value);

    await expect(metadata({})).rejects.toThrow('NOT_FOUND');
  }
);

it.each([
  [{}, undefined],
  [{ id: 'ab'.repeat(16) }, { index: false, follow: false }],
  [{ brand: 'Acme' }, { index: false, follow: false }],
  [{ id: '' }, { index: false, follow: false }],
])(
  'keeps a result out of search engines: %j',
  async (searchParams, robots) => {
    vi.stubEnv('POST0_AI_RECOMMEND_ENABLED', 'true');

    const meta = await metadata(searchParams);

    expect(meta.robots).toEqual(robots);
    expect(meta.title).toBe('Does ChatGPT Recommend You? Free AI Answer Check');
    expect(meta.alternates?.canonical).toContain(
      '/tools/does-chatgpt-recommend-you'
    );
  }
);
