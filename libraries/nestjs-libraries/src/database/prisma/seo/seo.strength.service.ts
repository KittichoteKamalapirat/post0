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
// Reading one as it is added costs the customer nothing, and counts against the
// one key the whole install shares. Past this, the sweep reads it
const READS_ON_ADD_PER_DAY = 20;
// the rows one cycle of the sweep takes on, 5 calls at the most
const PER_CYCLE = 5 * AHREFS_MAX_TARGETS;
const DAYS_SHOWN = 365;
const DAYS_COMPARED = 30;

const today = () => dayjs.utc().startOf('day');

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

  // one call for these websites, and what it says is kept for each
  private async read(sites: { organizationId: string; domain: string }[]) {
    const ratings = await this._ahrefsService.domainRatings(
      uniq(sites.map((p) => p.domain))
    );
    const at = new Date();
    await eachInSweep(
      'website strength',
      sites.map((site) => ({ ...site, id: site.organizationId })),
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
      const due = await this._seoStrengthRepository.getDueSites(
        today().toDate(),
        PER_CYCLE,
        seoOrgs()
      );
      // a website several workspaces watch is asked about once
      const domains = uniq(due.map((p) => p.domain));
      for (const targets of chunk(domains, AHREFS_MAX_TARGETS)) {
        const asked = new Set(targets);
        try {
          await this.read(due.filter((p) => asked.has(p.domain)));
        } catch (err) {
          console.error('SEO website strength:', err);
          // the calls after this one would be asking too often too
          if (err instanceof AhrefsError && err.status === 429) {
            return;
          }
        }
      }
    } catch (err) {
      console.error('SEO website strength:', err);
    }
  }
}
