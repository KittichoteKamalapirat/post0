import { SeoRepository } from './seo.repository';
import { SeoStrengthRepository } from './seo.strength.repository';
import { seoMemory } from './seo.website.memory';

// every query a sweep starts from, run against two workspaces that each have
// something for it
const setup = () => {
  const db = seoMemory();
  const hoursAgo = (hours: number) =>
    new Date(Date.now() - hours * 60 * 60 * 1000);

  for (const org of ['ours', 'theirs']) {
    db.workspace(org);
    for (const table of [db.data.seoTracker, db.data.seoRankTracker]) {
      const tracker = {
        organizationId: org,
        deletedAt: null,
        emailEnabled: true,
        nextRunAt: hoursAgo(1),
        updatedAt: hoursAgo(2),
      };
      table.push(
        { ...tracker, id: `${org}-due`, pausedReason: null },
        { ...tracker, id: `${org}-paused`, pausedReason: 'credits' }
      );
    }
    for (const table of [db.data.seoCheck, db.data.seoLookup]) {
      const run = {
        organizationId: org,
        trackerId: `${org}-due`,
        // old enough that the rank report no longer waits for the AI email
        createdAt: hoursAgo(72),
      };
      table.push(
        { ...run, id: `${org}-running`, status: 'running', reportDue: false },
        { ...run, id: `${org}-ended`, status: 'done', reportDue: true }
      );
    }
    db.data.seoWebsite.push({
      organizationId: org,
      domain: 'acme.com',
      market: 'us',
      nextRunAt: hoursAgo(1),
    });
    db.data.seoStrengthSite.push({
      organizationId: org,
      domain: 'acme.com',
      checkedAt: hoursAgo(48),
      createdAt: hoursAgo(72),
    });
  }

  const model = { model: db.models } as never;
  const repository = new SeoRepository(
    model,
    model,
    model,
    model,
    model,
    db.transaction as never,
    model,
    model,
    model
  );
  const strength = new SeoStrengthRepository(
    model,
    model,
    db.transaction as never
  );
  return Object.assign(repository, {
    getDueSites: (take: number, orgs?: string[]) =>
      strength.getDueSites(new Date(), take, orgs),
  });
};

const queries = [
  'getRunningTrackerChecks',
  'getRunsToReport',
  'getDueTrackers',
  'getPausedTrackers',
  'getDueRankTrackers',
  'getPausedRankTrackers',
  'getRunningRankRuns',
  'getRankRunsToReport',
  'getDueWebsites',
  'getDueSites',
] as const;

describe('what a sweep reads', () => {
  const workspaces = async (
    query: (typeof queries)[number],
    orgs?: string[]
  ) =>
    (await setup()[query](10, orgs))
      .map(({ organizationId }) => organizationId)
      .sort();

  it.each(queries)('%s reads only the workspaces on a list', async (query) => {
    expect(await workspaces(query, ['ours'])).toEqual(['ours']);
    expect(await workspaces(query, ['nobody'])).toEqual([]);
  });

  it.each(queries)('%s reads every workspace with no list', async (query) => {
    expect(await workspaces(query)).toEqual(['ours', 'theirs']);
  });
});
