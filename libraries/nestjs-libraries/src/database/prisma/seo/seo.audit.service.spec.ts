import 'reflect-metadata';
import dayjs from 'dayjs';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListSeoAuditPagesDto } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { SeoAuditCrawler } from './seo.audit.crawler';
import { SeoAuditRepository } from './seo.audit.repository';
import { SeoAuditService } from './seo.audit.service';
import { SeoService } from './seo.service';

const mockStore = new Map<string, unknown>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    set: async (key: string, value: unknown, ...options: unknown[]) => {
      if (options.includes('NX') && mockStore.has(key)) {
        return null;
      }
      mockStore.set(key, value);
      return 'OK';
    },
    incr: async (key: string) => {
      mockStore.set(key, ((mockStore.get(key) as number) || 0) + 1);
      return mockStore.get(key);
    },
    expire: async () => 1,
    del: async (key: string) => mockStore.delete(key),
  },
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service',
  () => ({ SubscriptionService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);

type Row = Record<string, any>;

// enough of Prisma for the repository's own queries, so that what it filters by
// is what is tested
const table = (
  rows: Row[],
  defaults: () => Row,
  relations: Record<string, (row: Row) => Row | undefined> = {}
) => {
  const matches = (row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([key, want]) => {
      if (relations[key]) {
        const other = relations[key](row);
        return !!other && matches(other, want);
      }
      if (want && typeof want === 'object') {
        if ('in' in want) return want.in.includes(row[key]);
        if ('gte' in want) return row[key] >= want.gte;
        throw new Error(`The fake database has no filter for ${key}`);
      }
      return row[key] === want;
    });
  const pick = (row: Row, select?: Row) =>
    select
      ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]]))
      : { ...row };
  const findMany = async ({
    where,
    orderBy,
    skip = 0,
    take = Infinity,
    select,
  }: Row = {}) => {
    const found = rows.filter((row) => matches(row, where));
    if (orderBy) {
      const [[key, way]] = Object.entries(orderBy);
      found.sort((a, b) => (a[key] - b[key]) * (way === 'asc' ? 1 : -1));
    }
    return found.slice(skip, skip + take).map((row) => pick(row, select));
  };

  return {
    findMany,
    findFirst: async (query: Row) => (await findMany(query))[0] ?? null,
    count: async ({ where }: Row) => (await findMany({ where })).length,
    create: async ({ data, select }: Row) => {
      const row = { ...defaults(), ...data };
      rows.push(row);
      return pick(row, select);
    },
    // as skipDuplicates does: one row for an address of an audit
    createMany: async ({ data }: Row) => {
      const fresh = (data as Row[]).filter(
        (one) =>
          !rows.some((p) => p.auditId === one.auditId && p.url === one.url)
      );
      rows.push(...fresh.map((one) => ({ ...defaults(), ...one })));
      return { count: fresh.length };
    },
    updateMany: async ({ where, data }: Row) => {
      const found = rows.filter((row) => matches(row, where));
      for (const row of found) {
        for (const [key, value] of Object.entries<any>(data)) {
          row[key] = value?.increment ? row[key] + value.increment : value;
        }
        if ('updatedAt' in row) row.updatedAt = data.updatedAt ?? new Date();
      }
      return { count: found.length };
    },
    deleteMany: async ({ where }: Row) => {
      for (let index = rows.length - 1; index >= 0; index--) {
        if (matches(rows[index], where)) rows.splice(index, 1);
      }
    },
  };
};

// the real repository over rows kept in memory
const memory = () => {
  const audits: Row[] = [];
  const pages: Row[] = [];
  let made = 0;
  const seoSiteAudit = table(audits, () => ({
    id: `audit-${++made}`,
    status: 'running',
    pagesRead: 0,
    score: null,
    report: null,
    error: null,
    cutOff: false,
    createdAt: new Date(Date.now() + made),
    updatedAt: new Date(),
  }));
  const seoSiteAuditPage = table(pages, () => ({ findings: [] }), {
    audit: (page) => audits.find((p) => p.id === page.auditId),
  });
  const models = { seoSiteAudit, seoSiteAuditPage };
  const repository = new SeoAuditRepository(
    { model: models } as never,
    { model: models } as never,
    {
      model: { $transaction: (run: (tx: Row) => unknown) => run(models) },
    } as never
  );

  return { repository, audits, pages };
};

const HOME = `<html lang="en"><head><title>Acme</title></head><body>
<h1>Acme</h1><p>${'Acme schedules your posts. '.repeat(40)}</p>
<a href="/about">About</a><a href="/about-us">About us</a></body></html>`;

let routes: Record<string, () => Response>;
let asked: string[];
const page = (body: string) => () =>
  new Response(body, { headers: { 'content-type': 'text/html' } });

const setup = () => {
  const { repository, audits, pages } = memory();
  const start = jest.fn(async (_type: string, _options: any) => ({}));
  const temporal = {
    client: { getRawClient: () => ({ workflow: { start } }) },
  };
  // no pause between requests, there is nobody to be gentle with
  const crawler = new SeoAuditCrawler();
  const crawl = crawler.crawl.bind(crawler);
  crawler.crawl = (start, options) => crawl(start, { ...options, gapMs: 0 });
  const service = new SeoAuditService(
    repository,
    crawler,
    new SiteCheckService(),
    new SeoService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never
    ),
    temporal as never
  );
  const begin = async (org = 'org', domain = 'acme.com') =>
    (await service.start(org, { domain })).id;
  return { service, repository, audits, pages, start, temporal, begin };
};

const status = (code: number) => ({ status: code });

beforeEach(() => {
  mockStore.clear();
  process.env.POST0_SEO_ENABLED = 'true';
  delete process.env.POST0_SITE_AUDIT_MAX_PAGES;
  asked = [];
  routes = {
    'https://acme.com/': page(HOME),
    'https://acme.com/about': page(HOME),
    'https://acme.com/about-us': () =>
      new Response(null, { status: 301, headers: { location: '/about' } }),
  };
  jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    asked.push(url);
    return (
      routes[url]?.() ??
      new Response('', {
        status: 404,
        headers: { 'content-type': 'text/html' },
      })
    );
  });
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  delete process.env.POST0_SEO_ENABLED;
});

describe('SeoAuditService', () => {
  it('is not there when SEO is switched off', async () => {
    const { service } = setup();
    process.env.POST0_SEO_ENABLED = 'false';

    await expect(
      service.start('org', { domain: 'acme.com' })
    ).rejects.toMatchObject(status(404));
    await expect(service.list('org')).rejects.toMatchObject(status(404));
    await expect(service.get('org', 'x')).rejects.toMatchObject(status(404));
    await expect(service.cancel('org', 'x')).rejects.toMatchObject(status(404));
  });

  it('starts a background check of the website and returns its id', async () => {
    const { begin, audits, start } = setup();

    const id = await begin('org', 'www.acme.com');

    expect(audits[0]).toMatchObject({
      id,
      domain: 'www.acme.com',
      status: 'running',
      maxPages: 50,
    });
    expect(start).toHaveBeenCalledWith(
      'seoSiteAuditWorkflow',
      expect.objectContaining({
        workflowId: `seo-audit-${id}`,
        taskQueue: 'main',
        args: [{ organizationId: 'org', auditId: id }],
      })
    );
    // nothing is read in the request
    expect(asked).toEqual([]);
  });

  it.each([
    [undefined, 50],
    ['120', 120],
    ['100000', 200],
    ['0', 50],
    ['lots', 50],
  ])('reads up to the pages the server allows: %s', async (set, pages) => {
    if (set !== undefined) {
      process.env.POST0_SITE_AUDIT_MAX_PAGES = set;
    }
    const { begin, audits, service } = setup();

    await begin();

    expect(audits[0].maxPages).toBe(pages);
    expect((await service.list('org')).maxPages).toBe(pages);
  });

  it('refuses what is not a website', async () => {
    const { begin, audits } = setup();

    await expect(begin('org', '127.0.0.1')).rejects.toMatchObject(status(400));
    await expect(begin('org', 'localhost')).rejects.toMatchObject(status(400));
    expect(audits).toHaveLength(0);
  });

  it('runs one check at a time for a workspace', async () => {
    const { begin } = setup();
    await begin('org');

    await expect(begin('org', 'other.com')).rejects.toMatchObject(status(409));
    await expect(begin('another')).resolves.toBeDefined();
  });

  it('runs 3 checks a day for a workspace, stopped ones included', async () => {
    const { begin, service, audits } = setup();
    for (let run = 0; run < 3; run++) {
      await service.cancel('org', await begin());
    }

    await expect(begin()).rejects.toMatchObject(status(429));
    audits.forEach((p) => (p.createdAt = dayjs().subtract(2, 'day').toDate()));
    await expect(begin()).resolves.toBeDefined();
  });

  it("does not let strangers use up a website's checks", async () => {
    const { begin } = setup();
    for (let workspace = 0; workspace < 11; workspace++) {
      await begin(`org-${workspace}`, 'www.acme.com');
    }

    await expect(begin('one-more', 'acme.com')).resolves.toBeDefined();
  });

  it('does not count a check that we cut off against the day', async () => {
    const { begin, service, audits } = setup();
    await service.fail('org', await begin());
    await begin();
    audits[1].updatedAt = dayjs().subtract(41, 'minute').toDate();
    await service.cancel('org', await begin());

    // two were cut off, so two of the three are left
    await service.cancel('org', await begin());
    await service.cancel('org', await begin());

    await expect(begin()).rejects.toMatchObject(status(429));
  });

  it('keeps the last 10 checks', async () => {
    const { begin, repository, audits } = setup();
    for (let old = 0; old < 10; old++) {
      const { id } = await repository.createAudit('org', `${old}.com`, 50);
      await repository.endAudit('org', id, { status: 'done' });
      audits[old].createdAt = dayjs()
        .subtract(20 - old, 'day')
        .toDate();
    }

    await begin();

    expect(audits).toHaveLength(10);
    expect(audits.map((p) => p.domain)).not.toContain('0.com');
  });

  it('says so when the background work cannot start', async () => {
    const { begin, start, audits, temporal } = setup();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    start.mockRejectedValueOnce(new Error('down'));

    await expect(begin()).rejects.toMatchObject(status(503));
    // nothing ran, so nothing is listed or counted
    expect(audits).toHaveLength(0);

    temporal.client = undefined as never;
    await expect(begin()).rejects.toMatchObject(status(503));
    expect(audits).toHaveLength(0);
  });

  it('reads the website, scores it and lists what is wrong page by page', async () => {
    const { begin, service } = setup();
    const id = await begin();

    await service.run('org', id);

    const audit = await service.get('org', id, 1);
    expect(audit).toMatchObject({
      status: 'done',
      domain: 'acme.com',
      pagesRead: 2,
      page: 1,
      pageCount: 1,
    });
    expect(audit.score).toBeGreaterThan(0);
    expect(audit.report!.pages.total).toBe(2);
    expect(audit.pages.map((p) => [p.url, p.severity])).toEqual([
      ['https://acme.com/', 'warning'],
      ['https://acme.com/about', 'warning'],
    ]);
    expect(audit.pages[0].findings).toContainEqual({
      kind: 'description_missing',
    });
    expect(
      audit.report!.issues.find((p) => p.kind === 'title_duplicate')!.pages
    ).toHaveLength(2);
  });

  it('reads nothing for a workspace the list has since left out', async () => {
    const { begin, service } = setup();
    const id = await begin();
    process.env.POST0_SEO_ORGS = 'someone-else';

    await service.run('org', id);
    delete process.env.POST0_SEO_ORGS;

    expect(asked).toEqual([]);
    await expect(service.get('org', id, 1)).resolves.toMatchObject({
      status: 'failed',
    });
  });

  it('reads nothing for a check still queued when SEO is switched off', async () => {
    const { begin, service } = setup();
    const id = await begin();
    process.env.POST0_SEO_ENABLED = 'false';

    await service.run('org', id);
    process.env.POST0_SEO_ENABLED = 'true';

    expect(asked).toEqual([]);
    await expect(service.get('org', id, 1)).resolves.toMatchObject({
      status: 'failed',
    });
  });

  it('gives the pages 20 at a time', async () => {
    const { begin, service } = setup();
    routes['https://acme.com/'] = page(
      Array.from({ length: 30 }, (_, i) => `<a href="/p${i}">x</a>`).join('')
    );
    for (let i = 0; i < 30; i++) {
      routes[`https://acme.com/p${i}`] = page(HOME.replace(/<a .*<\/a>/g, ''));
    }
    const id = await begin();
    await service.run('org', id);

    const second = await service.get('org', id, 2);

    expect(second.pageCount).toBe(2);
    expect(second.pages).toHaveLength(11);
    expect(second.pages[0].url).toBe('https://acme.com/p19');
  });

  it('reads the page rows only when a page of them is asked for', async () => {
    const { begin, service, repository } = setup();
    const id = await begin();
    await service.run('org', id);
    const getPages = jest.spyOn(repository, 'getPages');

    expect(await service.get('org', id)).toMatchObject({
      status: 'done',
      page: null,
      pageCount: 1,
      pages: [],
    });
    expect(getPages).not.toHaveBeenCalled();
    expect((await service.get('org', id, 1)).pages).toHaveLength(2);
  });

  it.each(['0', '2.5', 'two', '1e30'])('refuses page %s', (page) => {
    const query = plainToInstance(ListSeoAuditPagesDto, { page });

    expect(validateSync(query)).toHaveLength(1);
  });

  it('says why a website could not be read', async () => {
    const { begin, service } = setup();
    routes['https://acme.com/'] = () => new Response('', { status: 403 });
    const id = await begin();

    await service.run('org', id);

    expect(await service.get('org', id)).toMatchObject({
      status: 'failed',
      error: expect.stringContaining('error 403'),
      report: null,
      pages: [],
    });
  });

  it('carries on where an earlier try stopped', async () => {
    const { begin, service, repository } = setup();
    const id = await begin();
    await repository.addPage('org', id, {
      url: 'https://acme.com/',
      position: 0,
      facts: {
        finalUrl: 'https://acme.com/',
        hops: 0,
        status: 200,
        content: {
          title: 'Acme',
          description: '',
          headings: 1,
          words: 200,
          canonical: '',
          noindex: false,
          imagesWithoutAlt: 0,
          lang: 'en',
          links: ['https://acme.com/about'],
        },
      },
    });

    await service.run('org', id);

    expect(asked).not.toContain('https://acme.com/');
    expect(asked).toContain('https://acme.com/about');
    expect(await service.get('org', id)).toMatchObject({
      status: 'done',
      pagesRead: 2,
    });
  });

  it('stops reading once the check is stopped, and leaves it stopped', async () => {
    const { begin, service, repository } = setup();
    const id = await begin();
    const add = repository.addPage.bind(repository);
    repository.addPage = async (org, audit, row) => {
      await service.cancel(org, audit);
      return add(org, audit, row);
    };

    await service.run('org', id);

    expect(await service.get('org', id)).toMatchObject({
      status: 'cancelled',
      report: null,
    });
    expect(asked).not.toContain('https://acme.com/about');
    asked = [];
    await service.run('org', id);
    expect(asked).toEqual([]);
  });

  // addresses that turn out not to be pages: nothing is saved for them
  const downloads = (first: () => void) => {
    routes['https://acme.com/'] = page(
      Array.from({ length: 8 }, (_, i) => `<a href="/get/${i}">x</a>`).join('')
    );
    for (let i = 0; i < 8; i++) {
      routes[`https://acme.com/get/${i}`] = () => {
        first();
        return new Response('x', {
          headers: { 'content-type': 'application/octet-stream' },
        });
      };
    }
  };
  const fetched = () => asked.filter((url) => url.includes('/get/'));

  it('stops at the next batch when stopped, even with nothing to save', async () => {
    const { begin, service, audits } = setup();
    downloads(() => (audits[0].status = 'cancelled'));
    const id = await begin();

    await service.run('org', id);

    expect(fetched().length).toBeLessThanOrEqual(2);
  });

  it('stops an attempt the background work gave up on, and closes nothing', async () => {
    const { begin, service, audits } = setup();
    const attempt = new AbortController();
    downloads(() => attempt.abort());
    const id = await begin();

    await service.run('org', id, attempt.signal);

    expect(fetched().length).toBeLessThanOrEqual(2);
    expect(audits[0]).toMatchObject({ status: 'running', report: null });
  });

  it('does not blame the website when the attempt was cancelled', async () => {
    const { begin, service, audits } = setup();
    const attempt = new AbortController();
    routes['https://acme.com/robots.txt'] = () => {
      attempt.abort();
      return new Response('');
    };
    const id = await begin();

    await service.run('org', id, attempt.signal);

    expect(audits[0]).toMatchObject({ status: 'running', error: null });
  });

  it('shows a workspace only its own checks', async () => {
    const { begin, service } = setup();
    const id = await begin();

    await expect(service.get('other', id)).rejects.toMatchObject(status(404));
    await expect(service.cancel('other', id)).rejects.toMatchObject(
      status(404)
    );
    expect((await service.list('other')).audits).toEqual([]);
    await service.run('other', id);
    expect(asked).toEqual([]);
    expect((await service.get('org', id)).status).toBe('running');
  });

  it("keeps a workspace from another one's rows", async () => {
    const { begin, service, repository, audits, pages } = setup();
    const id = await begin();
    await service.run('org', id);

    expect(await repository.getAudits('other')).toEqual([]);
    expect(await repository.getAudit('other', id)).toBeNull();
    expect(await repository.getRunningAudits('other')).toEqual([]);
    expect(await repository.countAuditsSince('other', new Date(0))).toBe(0);
    expect(await repository.getCrawled('other', id)).toEqual([]);
    expect(await repository.getPages('other', id, 0, 20)).toEqual([]);
    await repository.deleteOldAudits('other', 0);
    // even a running one can be neither ended nor added to
    audits[0].status = 'running';
    const running = JSON.stringify([audits, pages]);
    await repository.endAudit('other', id, { status: 'failed' });
    expect(
      await repository.addPage('other', id, {
        url: 'https://acme.com/theirs',
        position: 9,
        facts: { finalUrl: 'https://acme.com/theirs', hops: 0, status: 200 },
      })
    ).toBe(false);
    await repository.finishAudit('other', id, {
      score: 0,
      report: {} as never,
      findings: new Map(),
      aliases: ['https://acme.com/'],
    });

    expect(JSON.stringify([audits, pages])).toBe(running);
  });

  it('closes a check that stopped moving, not one that waits its turn', async () => {
    const { begin, service, audits } = setup();
    const id = await begin();
    // the background work gives up after 35 minutes, the wait included
    audits[0].updatedAt = dayjs().subtract(36, 'minute').toDate();
    expect((await service.get('org', id)).status).toBe('running');

    audits[0].updatedAt = dayjs().subtract(41, 'minute').toDate();

    expect((await service.list('org')).audits[0]).toMatchObject({
      status: 'failed',
      error: expect.stringContaining('did not finish'),
    });
    // and the next one can start
    await expect(begin()).resolves.toBeDefined();
  });

  it('marks a check the background work gave up on, not a finished one', async () => {
    const { begin, service, audits } = setup();
    const id = await begin();

    await service.fail('org', id);
    expect(audits[0].status).toBe('failed');

    audits[0].status = 'done';
    await service.fail('org', id);
    expect(audits[0].status).toBe('done');
  });
});
