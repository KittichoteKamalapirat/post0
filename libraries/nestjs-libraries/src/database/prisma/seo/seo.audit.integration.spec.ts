import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { unusedWorkspace } from '../organizations/workspace-content';
import { SeoAuditCrawler } from './seo.audit.crawler';
import { SeoAuditRepository } from './seo.audit.repository';
import { SeoAuditService } from './seo.audit.service';
import { SeoService } from './seo.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async () => 1,
    expire: async () => 1,
    set: async () => 'OK',
    del: async () => 1,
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

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('SEO site audits in PostgreSQL', () => {
  let db: PrismaClient;
  let repository: SeoAuditRepository;
  const made: string[] = [];

  const workspace = async () => {
    const { id } = await db.organization.create({
      data: { name: `audit-${randomUUID()}` },
    });
    made.push(id);
    return id;
  };
  const facts = (finalUrl: string, alias = false) => ({
    finalUrl,
    hops: alias ? 1 : 0,
    status: 200,
    ...(alias ? { alias } : {}),
  });
  const page = (path: string, position: number, alias = false) => ({
    url: `https://acme.com${path}`,
    position,
    facts: facts(`https://acme.com${path}`, alias),
  });
  const report = {
    pages: { total: 1, problem: 1, warning: 0, fine: 0 },
    limit: null,
    blocked: 0,
    sitemap: 'none' as const,
    issues: [],
  };

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
    const model = { model: db } as never;
    repository = new SeoAuditRepository(model, model, model);
    process.env.POST0_SEO_ENABLED = 'true';
  });
  afterAll(async () => {
    const where = { organizationId: { in: made } };
    await db.seoSiteAudit.deleteMany({ where });
    await db.organization.deleteMany({ where: { id: { in: made } } });
    await db.$disconnect();
    delete process.env.POST0_SEO_ENABLED;
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps each address once and counts the pages', async () => {
    const org = await workspace();
    const { id } = await repository.createAudit(org, 'acme.com', 50);

    await repository.addPage(org, id, page('/', 0));
    await repository.addPage(org, id, page('/', 0));
    await repository.addPage(org, id, page('/moved', 1, true));
    await Promise.all(
      [2, 2].map((at) => repository.addPage(org, id, page('/twice', at)))
    );

    expect((await repository.getAudit(org, id))!.pagesRead).toBe(2);
    expect((await repository.getCrawled(org, id)).map((p) => p.url)).toEqual(
      ['/', '/moved', '/twice'].map((p) => `https://acme.com${p}`)
    );
  });

  it('keeps one workspace out of another', async () => {
    const [org, other] = [await workspace(), await workspace()];
    const { id } = await repository.createAudit(org, 'acme.com', 50);
    await repository.addPage(org, id, page('/', 0));

    expect(await repository.getAudit(other, id)).toBeNull();
    expect(await repository.getAudits(other)).toEqual([]);
    expect(await repository.getCrawled(other, id)).toEqual([]);
    expect(await repository.getPages(other, id, 0, 20)).toEqual([]);
    expect(await repository.addPage(other, id, page('/x', 1))).toBe(false);
    await repository.endAudit(other, id, { status: 'cancelled' });
    await repository.finishAudit(other, id, {
      score: 1,
      report,
      findings: new Map(),
      aliases: ['https://acme.com/'],
    });

    expect((await repository.getAudit(org, id))!.status).toBe('running');
    expect(await repository.getCrawled(org, id)).toHaveLength(1);
  });

  it('writes the findings once, and drops the addresses that only led elsewhere', async () => {
    const org = await workspace();
    const { id } = await repository.createAudit(org, 'acme.com', 50);
    await repository.addPage(org, id, page('/', 0));
    await repository.addPage(org, id, page('/moved', 1, true));

    await repository.finishAudit(org, id, {
      score: 70,
      report,
      findings: new Map([
        ['https://acme.com/', [{ kind: 'title_missing' }]],
        ['https://acme.com/moved', []],
      ]),
      aliases: ['https://acme.com/moved'],
    });
    await repository.endAudit(org, id, { status: 'failed', error: 'late' });

    expect(await repository.getAudit(org, id)).toMatchObject({
      status: 'done',
      score: 70,
      report,
      error: null,
    });
    expect(await repository.getPages(org, id, 0, 20)).toEqual([
      expect.objectContaining({ url: 'https://acme.com/' }),
    ]);
    expect((await repository.getPages(org, id, 0, 20))[0].findings).toEqual([
      { kind: 'title_missing' },
    ]);
    expect(await repository.addPage(org, id, page('/late', 2))).toBe(false);
  });

  it('forgets the oldest audits with their pages', async () => {
    const org = await workspace();
    const ids: string[] = [];
    for (let at = 0; at < 3; at++) {
      const { id } = await repository.createAudit(org, 'acme.com', 50);
      await repository.addPage(org, id, page('/', 0));
      await db.seoSiteAudit.update({
        where: { id },
        data: { createdAt: new Date(Date.UTC(2026, 0, at + 1)) },
      });
      ids.push(id);
    }

    await repository.deleteOldAudits(org, 2);

    expect((await repository.getAudits(org)).map((p) => p.id)).toEqual([
      ids[2],
      ids[1],
    ]);
    expect(
      await db.seoSiteAuditPage.count({ where: { auditId: ids[0] } })
    ).toBe(0);
    expect(await repository.countAuditsSince(org, new Date(0))).toBe(2);
    expect(await repository.getRunningAudits(org)).toHaveLength(2);
  });

  it('leaves a cut off audit out of the count, and deletes only its own', async () => {
    const org = await workspace();
    const other = await workspace();
    const { id } = await repository.createAudit(org, 'acme.com', 50);
    await repository.createAudit(org, 'acme.com', 50);

    await repository.endAudit(org, id, { status: 'failed', cutOff: true });
    expect(await repository.countAuditsSince(org, new Date(0))).toBe(1);

    await repository.deleteAudit(other, id);
    expect(await repository.getAudit(org, id)).not.toBeNull();
    await repository.deleteAudit(org, id);
    expect(await repository.getAudit(org, id)).toBeNull();
  });

  it('counts a workspace that only has a site audit as used', async () => {
    const org = await workspace();
    await repository.createAudit(org, 'acme.com', 50);

    expect(
      await db.organization.count({ where: { id: org, ...unusedWorkspace } })
    ).toBe(0);
  });

  it('runs an audit from start to finish', async () => {
    const org = await workspace();
    jest.spyOn(global, 'fetch').mockImplementation(async (input) =>
      String(input) === 'https://acme.com/'
        ? new Response('<title>Acme</title><a href="/gone">gone</a>', {
            headers: { 'content-type': 'text/html' },
          })
        : new Response('', { status: 404 })
    );
    const service = new SeoAuditService(
      repository,
      new SeoAuditCrawler(),
      new SiteCheckService(),
      new SeoService(
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never
      ),
      {
        client: {
          getRawClient: () => ({ workflow: { start: async () => ({}) } }),
        },
      } as never
    );

    const { id } = await service.start(org, { domain: 'acme.com' });
    await service.run(org, id);

    const audit = await service.get(org, id, 1);
    expect(audit).toMatchObject({ status: 'done', pagesRead: 2 });
    expect(audit.pages.map((p) => [p.url, p.severity])).toEqual([
      ['https://acme.com/', 'problem'],
      ['https://acme.com/gone', 'problem'],
    ]);
    expect(audit.report!.issues.map((p) => p.kind)).toContain('broken_links');
  });
});
