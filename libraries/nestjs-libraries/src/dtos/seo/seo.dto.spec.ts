import { ValidationPipe } from '@nestjs/common';
import {
  CheckSeoRanksDto,
  ListSeoLookupsDto,
  SearchSeoKeywordsDto,
  SeoWebsiteDto,
  StartSeoCheckDto,
  SuggestSeoQuestionsDto,
} from './seo.dto';

// the same pipe the backend runs every body through
const pipe = new ValidationPipe({ transform: true });
const read = (metatype: any, body: object) =>
  pipe.transform(body, { type: 'body', metatype });

const check = {
  brand: ' Acme ',
  domain: 'https://www.Acme.com/pricing?ref=1',
  competitors: [
    { name: 'Rival', domain: 'http://rival.io/' },
    { name: 'Other' },
  ],
  questions: [' What is the best tool? ', 'Which tool is cheapest?'],
  engines: ['chatgpt', 'gemini', 'google_ai_overview'],
};

describe('StartSeoCheckDto', () => {
  it('stores bare domains and trimmed text', async () => {
    const body = await read(StartSeoCheckDto, {
      ...check,
      competitors: [...check.competitors, { name: 'Blank', domain: '  ' }],
    });

    expect(body).toMatchObject({
      brand: 'Acme',
      domain: 'acme.com',
      competitors: [
        { name: 'Rival', domain: 'rival.io' },
        { name: 'Other' },
        { name: 'Blank' },
      ],
      questions: ['What is the best tool?', 'Which tool is cheapest?'],
    });
    expect(body.competitors[2].domain).toBeUndefined();
  });

  const questions = (count: number) =>
    Array.from({ length: count }, (_, i) => `Question number ${i}`);

  it('accepts the largest request', async () => {
    await expect(
      read(StartSeoCheckDto, {
        ...check,
        brand: 'b'.repeat(80),
        domain: `${'a.'.repeat(125)}com`,
        competitors: Array.from({ length: 5 }, (_, i) => ({ name: `R${i}` })),
        questions: [...questions(9), 'q'.repeat(300)],
      })
    ).resolves.toBeDefined();
  });

  it.each([
    ['no brand', { brand: '  ' }],
    ['a long brand', { brand: 'b'.repeat(81) }],
    ['no domain', { domain: '' }],
    ['a domain without a suffix', { domain: 'localhost' }],
    ['a very long domain', { domain: `${'a.'.repeat(20000)}com` }],
    [
      'a rival with a very long domain',
      { competitors: [{ name: 'R', domain: `${'a.'.repeat(20000)}com` }] },
    ],
    ['an IP address', { domain: 'http://127.0.0.1' }],
    ['words as a domain', { domain: 'not a domain' }],
    ['six rivals', { competitors: questions(6).map((name) => ({ name })) }],
    ['a rival without a name', { competitors: [{ domain: 'rival.io' }] }],
    [
      'a rival with a bad domain',
      { competitors: [{ name: 'R', domain: 'x' }] },
    ],
    ['no questions', { questions: [] }],
    ['eleven questions', { questions: questions(11) }],
    ['a short question', { questions: ['why?'] }],
    ['a long question', { questions: ['q'.repeat(301)] }],
    ['the same question twice', { questions: ['Which one?', 'which one? '] }],
    ['no engines', { engines: [] }],
    ['an unknown engine', { engines: ['copilot'] }],
    ['the same engine twice', { engines: ['gemini', 'gemini'] }],
  ])('rejects %s', async (_, change) => {
    await expect(
      read(StartSeoCheckDto, { ...check, ...change })
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('SuggestSeoQuestionsDto', () => {
  const ask = {
    brand: 'Acme',
    domain: 'www.acme.com',
    description: 'Schedules social posts',
  };

  it('takes a description of 10 to 600 characters', async () => {
    await expect(read(SuggestSeoQuestionsDto, ask)).resolves.toMatchObject({
      domain: 'acme.com',
    });
    for (const description of ['too short', 'd'.repeat(601)]) {
      await expect(
        read(SuggestSeoQuestionsDto, { ...ask, description })
      ).rejects.toMatchObject({ status: 400 });
    }
  });
});

describe('SearchSeoKeywordsDto', () => {
  const search = { keyword: ' meal planner ', market: 'th' };

  it('trims the keyword', async () => {
    await expect(read(SearchSeoKeywordsDto, search)).resolves.toMatchObject({
      keyword: 'meal planner',
      market: 'th',
    });
  });

  it.each([
    ['one character', { keyword: ' a ' }],
    ['more than 80 characters', { keyword: 'k'.repeat(81) }],
    ['no keyword', { keyword: undefined }],
    ['an unknown market', { market: 'moon' }],
    ['a market that is only an object key', { market: 'constructor' }],
  ])('rejects %s', async (_, change) => {
    await expect(
      read(SearchSeoKeywordsDto, { ...search, ...change })
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('CheckSeoRanksDto', () => {
  const ranks = {
    domain: 'https://www.Acme.com/pricing',
    keywords: [' meal planner ', 'recipe app'],
    market: 'us',
  };
  const many = (count: number) =>
    Array.from({ length: count }, (_, i) => `keyword ${i}`);

  it('stores the bare domain and trimmed keywords', async () => {
    await expect(read(CheckSeoRanksDto, ranks)).resolves.toMatchObject({
      domain: 'acme.com',
      keywords: ['meal planner', 'recipe app'],
    });
  });

  it.each([
    [['k'.repeat(80), 'ok']],
    [many(10)],
    [['website builder', 'paid: ads', 'composite: materials', 'site map']],
    [['pizza \u{1F355} near me', 'caf\u00e9 \u65b0\u5bbf']],
  ])('accepts the keywords %j', async (keywords) => {
    await expect(
      read(CheckSeoRanksDto, { ...ranks, keywords })
    ).resolves.toBeDefined();
  });

  it.each([
    ['no domain', { domain: '' }],
    ['a domain without a suffix', { domain: 'localhost' }],
    ['a very long domain', { domain: `${'a.'.repeat(20000)}com` }],
    ['no keywords', { keywords: [] }],
    ['eleven keywords', { keywords: many(11) }],
    ['the same keyword twice', { keywords: ['Recipe app', 'recipe APP '] }],
    ['a one character keyword', { keywords: ['a'] }],
    ['a long keyword', { keywords: ['k'.repeat(81)] }],
    ['keywords that are not text', { keywords: [123] }],
    ['a site: search', { keywords: ['site:acme.com recipes'] }],
    ['an operator after other words', { keywords: ['recipes INTITLE:app'] }],
    ['an excluded operator', { keywords: ['recipes -inurl:blog'] }],
    ['an operator on a second line', { keywords: ['recipes\nfiletype:pdf'] }],
    ['an unknown market', { market: 'moon' }],
    // the database cannot keep the first and the last of these
    ['a NUL character', { keywords: ['recipe\u0000app'] }],
    ['a tab inside a keyword', { keywords: ['recipe\tapp'] }],
    ['half of an emoji', { keywords: ['recipe \ud83c'] }],
  ])('rejects %s', async (_, change) => {
    await expect(
      read(CheckSeoRanksDto, { ...ranks, ...change })
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('ListSeoLookupsDto', () => {
  const query = (body: object) =>
    pipe.transform(body, { type: 'query', metatype: ListSeoLookupsDto });

  it('takes one of the two kinds', async () => {
    await expect(query({ kind: 'ranks' })).resolves.toMatchObject({
      kind: 'ranks',
    });
    for (const kind of [undefined, 'checks', ['keywords', 'ranks']]) {
      await expect(query({ kind })).rejects.toMatchObject({ status: 400 });
    }
  });
});

describe('SeoWebsiteDto', () => {
  it.each([
    ['https://www.Acme.com/pricing?ref=1', 'www.acme.com'],
    ['acme.com.', 'acme.com'],
    ['  blog.acme.co.th  ', 'blog.acme.co.th'],
    ['http://acme.com:8080', 'acme.com'],
  ])('reads %s as %s', async (typed, domain) => {
    await expect(read(SeoWebsiteDto, { domain: typed })).resolves.toEqual({
      domain,
    });
  });

  it.each([
    'http://127.0.0.1',
    '10.0.0.5',
    '2130706433',
    'https://[::1]/',
    'localhost',
    'redis',
    '',
    'not a website',
  ])('refuses %j', async (domain) => {
    await expect(read(SeoWebsiteDto, { domain })).rejects.toThrow();
  });
});
