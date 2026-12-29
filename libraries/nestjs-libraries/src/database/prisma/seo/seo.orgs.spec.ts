import { seoOpenToAll, seoOrgs, seoStartupLine } from './seo.orgs';
import { SeoService } from './seo.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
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

const KEYS = [
  'POST0_SEO_ENABLED',
  'POST0_SEO_ORGS',
  'POST0_SEO_PACKS_ENABLED',
] as const;
const env = { ...process.env };

const set = (values: Partial<Record<(typeof KEYS)[number], string>>) => {
  KEYS.forEach((key) => delete process.env[key]);
  Object.assign(process.env, values);
};

afterAll(() => {
  process.env = env;
});

describe('the workspaces SEO is open to', () => {
  // switch, list, then what a listed and another workspace get
  it.each([
    [undefined, undefined, false, false],
    [undefined, 'ours', false, false],
    ['false', 'ours', false, false],
    ['true', undefined, true, true],
    ['true', 'ours', true, false],
    ['true', ' first , ours ,', true, false],
    ['true', 'ours\n', true, false],
    // as the list arrives from a file that keeps the quotes
    ['true', '"ours"', true, false],
    ['true', "'first, ours'", true, false],
    ['true', ' "first", "ours" ', true, false],
    // a list that is set but names nobody closes SEO to everyone
    ['true', '', false, false],
    ['true', '   ', false, false],
    ['true', ' , ,', false, false],
    ['true', '""', false, false],
    ['true', "''", false, false],
    ['true', 'garbage', false, false],
  ])(
    'with the switch %p and the list %p',
    (enabled, list, ours, theirs) => {
      set({
        ...(enabled === undefined ? {} : { POST0_SEO_ENABLED: enabled }),
        ...(list === undefined ? {} : { POST0_SEO_ORGS: list }),
      });

      expect(SeoService.enabledFor('ours')).toBe(ours);
      expect(SeoService.enabledFor('theirs')).toBe(theirs);
      // a page with no workspace says it only when everyone has it
      expect(seoOpenToAll()).toBe(ours && theirs);
    }
  );

  it('matches a whole id, never a part of one', () => {
    set({ POST0_SEO_ENABLED: 'true', POST0_SEO_ORGS: 'ours-and-more' });

    expect(SeoService.enabledFor('ours')).toBe(false);
  });

  it('reads the list as trimmed ids, and as no list only when not defined', () => {
    set({ POST0_SEO_ORGS: ' first ,, second,' });
    expect(seoOrgs()).toEqual(['first', 'second']);

    set({ POST0_SEO_ORGS: '' });
    expect(seoOrgs()).toEqual([]);

    set({});
    expect(seoOrgs()).toBeUndefined();
  });

  it.each([
    [undefined, 'ours', 'SEO is off'],
    ['true', undefined, 'SEO is open to every workspace'],
    ['true', 'ours, also-ours', 'SEO is open to 2 listed workspace(s)'],
    ['true', '', 'SEO is open to 0 listed workspace(s)'],
  ])(
    'tells at start with the switch %p and the list %p, naming no one',
    (enabled, list, line) => {
      set({
        ...(enabled === undefined ? {} : { POST0_SEO_ENABLED: enabled }),
        ...(list === undefined ? {} : { POST0_SEO_ORGS: list }),
      });

      expect(seoStartupLine()).toBe(line);
    }
  );

  it('sells packs only to a workspace SEO is open to', () => {
    set({
      POST0_SEO_ENABLED: 'true',
      POST0_SEO_ORGS: 'ours',
      POST0_SEO_PACKS_ENABLED: 'true',
    });
    expect(SeoService.packsEnabled('ours')).toBe(true);
    expect(SeoService.packsEnabled('theirs')).toBe(false);

    set({ POST0_SEO_ENABLED: 'true', POST0_SEO_PACKS_ENABLED: 'true' });
    expect(SeoService.packsEnabled('theirs')).toBe(true);
  });
});
