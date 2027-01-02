import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { chunk, findLast, groupBy, round, uniq } from 'lodash';
import {
  AHREFS_MAX_TARGETS,
  AhrefsError,
  AhrefsService,
} from '@post0/nestjs-libraries/ahrefs/ahrefs.service';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import { SeoStrengthRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.repository';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import {
  eachInSweep,
  SeoService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import {
  SEO_STRENGTH_MAX_SITES,
  SeoStrength,
  SeoStrengthDto,
  SeoStrengthPoint,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

dayjs.extend(utc);

const FULL = `You can watch up to ${SEO_STRENGTH_MAX_SITES} websites. Remove one first.`;
const NOT_WATCHED = 'Website not found';
const BUSY = 'Something else is being started. Try again in a moment.';
const LOCK_SECONDS = 10;
// A website is read as it is added, free to the customer, with the one key the
// whole install shares. Each workspace gets this many of those reads a UTC day,
// which holds back one workspace and not the install. Past it the sweep reads
const READS_ON_ADD_PER_DAY = 20;
// the rows one cycle of the sweep takes on, as many as one call can ask about
const PER_CYCLE = AHREFS_MAX_TARGETS;
// how it may answer a whole call for one website it does not take, like a name on
// no public ending
const REFUSED = [400, 422];
// A refused call is asked again in halves until that website is alone. In a full
// batch 21 calls find one and answer all the others, and 11 reach some single
// website, so a cycle settles at least one unless each call takes seconds
const CALLS_PER_CYCLE = 24;
// No call starts after this and each gives up after 15s, so under 45s in all
const LAST_CALL_MS = 30 * 1000;
// while this is set, Ahrefs is not asked
const PAUSE_KEY = 'seoStrengthPause';
const PAUSE_SECONDS = 60 * 60;
const MAX_PAUSE_SECONDS = 24 * 60 * 60;
const DAYS_SHOWN = 365;
const DAYS_COMPARED = 30;

const today = () => dayjs.utc().startOf('day');

// How long to leave Ahrefs alone after a call that failed. A refused key, too
// many calls or a provider that is down would only answer the same
const pauseFor = ({ status, retryAfter }: AhrefsError) => {
  if (status === 429) {
    return Math.min(retryAfter ?? PAUSE_SECONDS, MAX_PAUSE_SECONDS);
  }
  return status === 401 || status === 403 || status >= 500 ? PAUSE_SECONDS : 0;
};

// since the newest reading at least 30 days before the latest, or since the
// first one while there is less history
const changeOf = (points: SeoStrengthPoint[]) => {
  if (points.length < 2) {
    return null;
  }
  const latest = points[points.length - 1];
  const from = dayjs
    .utc(latest.day)
    .subtract(DAYS_COMPARED, 'day')
    .format('YYYY-MM-DD');
  const base = findLast(points, (p) => p.day <= from) ?? points[0];
  return {
    by: round(latest.rating - base.rating, 1),
    days: dayjs.utc(latest.day).diff(dayjs.utc(base.day), 'day'),
  };
};

// "Website strength": the Domain Rating of the websites a workspace watches,
// kept once a day. It is free, so no credits are read or charged
@Injectable()
export class SeoStrengthService {
  constructor(
    private _seoStrengthRepository: SeoStrengthRepository,
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _ahrefsService: AhrefsService
  ) {}

  // there is no such thing without a key
  private assertOn(org: string) {
    this._seoService.assertEnabled(org);
    if (!this._ahrefsService.enabled()) {
      throw new HttpException('Not found', 404);
    }
  }

  // what is stored, nothing is asked of the provider
  async get(org: string): Promise<SeoStrength> {
    this._seoService.assertEnabled(org);
    if (!this._ahrefsService.enabled()) {
      return { enabled: false };
    }
    const [sites, readings] = await Promise.all([
      this._seoStrengthRepository.getSites(org),
      this._seoStrengthRepository.getReadings(
        org,
        today().subtract(DAYS_SHOWN, 'day').toDate()
      ),
    ]);
    const byDomain = groupBy(readings, 'domain');

    return {
      enabled: true,
      max: SEO_STRENGTH_MAX_SITES,
      today: today().format('YYYY-MM-DD'),
      sites: sites.map(({ domain }) => {
        const points = (byDomain[domain] ?? []).map(({ day, rating }) => ({
          day: day.toISOString().slice(0, 10),
          rating,
        }));
        return {
          domain,
          rating: points[points.length - 1]?.rating ?? null,
          points,
          change: changeOf(points),
        };
      }),
      suggested: sites.length
        ? null
        : (await this._seoRepository.getWebsite(org))?.domain ?? null,
    };
  }

  async add(org: string, { domain }: SeoStrengthDto) {
    this.assertOn(org);
    // two adds at the same moment would both find room for one more
    const read = await this._seoService.withLock(
      `seoStrength:${org}`,
      LOCK_SECONDS,
      BUSY,
      async () => {
        const sites = await this._seoStrengthRepository.getSites(org);
        const watched = sites.find((p) => p.domain === domain);
        if (!watched && sites.length >= SEO_STRENGTH_MAX_SITES) {
          throw new HttpException(FULL, 409);
        }
        await this._seoStrengthRepository.addSite(org, domain);
        return !watched?.checkedAt || today().isAfter(watched.checkedAt);
      }
    );

    if (
      read &&
      !(await ioRedis.get(PAUSE_KEY)) &&
      (await this._seoService.countToday('seoStrength', org)) <=
        READS_ON_ADD_PER_DAY
    ) {
      // it is watched either way, and the sweep asks again
      await this.read([{ organizationId: org, domain }]).catch((err) =>
        console.error(`SEO website strength ${org}:`, err)
      );
    }

    return { domain };
  }

  async remove(org: string, { domain }: SeoStrengthDto) {
    this.assertOn(org);
    const { count } = await this._seoStrengthRepository.removeSite(org, domain);
    if (!count) {
      throw new HttpException(NOT_WATCHED, 404);
    }
    return { domain };
  }

  // asks about these websites and keeps the answer for each
  private async read(sites: { organizationId: string; domain: string }[]) {
    const started = Date.now();
    const batches = [uniq(sites.map((p) => p.domain))];

    for (
      let calls = 0;
      batches.length &&
      calls < CALLS_PER_CYCLE &&
      Date.now() - started < LAST_CALL_MS;
      calls++
    ) {
      const targets = batches.shift()!;
      let ratings = new Map<string, number>();
      try {
        ratings = await this._ahrefsService.domainRatings(targets);
      } catch (err) {
        if (!(err instanceof AhrefsError)) {
          throw err;
        }
        if (!REFUSED.includes(err.status)) {
          const seconds = pauseFor(err);
          if (seconds) {
            await ioRedis.set(PAUSE_KEY, '1', 'EX', seconds);
          }
          throw err;
        }
        if (targets.length > 1) {
          batches.unshift(...chunk(targets, Math.ceil(targets.length / 2)));
          continue;
        }
        // alone and still refused: kept below as having no number today
        console.error('SEO website strength, a website was refused:', err);
      }
      await this.keep(sites, targets, ratings);
    }
  }

  private async keep(
    sites: { organizationId: string; domain: string }[],
    targets: string[],
    ratings: Map<string, number>
  ) {
    const answered = new Set(targets);
    const at = new Date();
    await eachInSweep(
      'website strength',
      sites
        .filter((p) => answered.has(p.domain))
        .map((site) => ({ ...site, id: site.organizationId })),
      ({ organizationId, domain }) =>
        this._seoStrengthRepository.saveReading(
          organizationId,
          domain,
          ratings.get(domain) ?? null,
          at
        )
    );
  }

  // Part of the SEO sweep. It never throws, so nothing else in the sweep stops
  // for it. What a call did not answer stays due, and is asked next cycle
  async startDueRuns() {
    if (!SeoService.enabled() || !this._ahrefsService.enabled()) {
      return;
    }

    try {
      if (await ioRedis.get(PAUSE_KEY)) {
        return;
      }
      const due = await this._seoStrengthRepository.getDueSites(
        today().toDate(),
        PER_CYCLE,
        seoOrgs()
      );
      if (due.length) {
        await this.read(due);
      }
    } catch (err) {
      console.error('SEO website strength:', err);
    }
  }
}
