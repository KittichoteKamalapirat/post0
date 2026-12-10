import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { uniqBy } from 'lodash';
import { Post0BatchRepository } from './post0-batch.repository';

dayjs.extend(utc);

type Subscription = {
  gives_access?: boolean;
  current_period_ends_at?: number | null;
  entitlements?: { items?: Array<{ id?: string }> };
};

@Injectable()
export class Post0AccessService {
  constructor(private batches: Post0BatchRepository) {}

  enabled() {
    return process.env.POST0_ENABLED === 'true';
  }

  assertEnabled() {
    if (!this.enabled()) {
      throw new ServiceUnavailableException('Post0 publishing is not configured.');
    }
  }

  freeVideosPerMonth() {
    return Number(process.env.POST0_FREE_VIDEOS_PER_MONTH || 5);
  }

  // Videos counted against the free quota in the current UTC month.
  async usage(organizationId: string) {
    this.assertEnabled();
    return {
      used: await this.batches.countVideos(organizationId, new Date()),
      limit: this.freeVideosPerMonth(),
    };
  }

  // True when every UTC month the dates fall in has room for one more video.
  // excludeBatchIds are the saves or Post0 batches being edited, so an edit
  // is not a new video.
  async withinFreeQuota(organizationId: string, dates: Date[], excludeBatchIds: string[] = []) {
    for (const date of uniqBy(dates, (item) => dayjs.utc(item).format('YYYY-MM'))) {
      if ((await this.batches.countVideos(organizationId, date, excludeBatchIds)) >=
          this.freeVideosPerMonth()) return false;
    }
    return true;
  }

  async hasActivePro(userId: string): Promise<boolean> {
    this.assertEnabled();
    const key = process.env.POST0_REVENUECAT_SECRET_KEY;
    const project = process.env.POST0_REVENUECAT_PROJECT_ID;
    const entitlement = process.env.POST0_REVENUECAT_ENTITLEMENT_ID;
    const environment = process.env.POST0_REVENUECAT_ENVIRONMENT || 'production';
    if (!key || !project || !entitlement || !['production', 'sandbox'].includes(environment)) {
      throw new ServiceUnavailableException('Post0 subscription verification is not configured.');
    }

    let url: string | null =
      `https://api.revenuecat.com/v2/projects/${encodeURIComponent(project)}` +
      `/customers/${encodeURIComponent(userId)}/subscriptions?environment=${environment}&limit=100`;
    for (let page = 0; url && page < 10; page++) {
      let response: Response;
      try {
        response = await fetch(url, {
          headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      if (response.status === 404) return false;
      if (!response.ok) {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      let body: { items?: Subscription[]; next_page?: string | null };
      try {
        body = await response.json();
      } catch {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      if (!Array.isArray(body.items)) {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      if (body.items.some((item) =>
        item.gives_access === true &&
        typeof item.current_period_ends_at === 'number' &&
        item.current_period_ends_at > Date.now() &&
        item.entitlements?.items?.some((entry) => entry.id === entitlement)
      )) return true;
      if (!body.next_page) return false;
      const next = new URL(body.next_page, 'https://api.revenuecat.com');
      if (next.origin !== 'https://api.revenuecat.com' ||
          !next.pathname.startsWith(`/v2/projects/${encodeURIComponent(project)}/customers/${encodeURIComponent(userId)}/subscriptions`)) {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      next.searchParams.set('environment', environment);
      url = next.toString();
    }
    throw new ServiceUnavailableException('Could not verify Post0 subscription.');
  }
}
