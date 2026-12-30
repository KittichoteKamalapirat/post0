import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SubscriptionRepository } from '../subscriptions/subscription.repository';
import { STRIPE_PROVIDER } from '@post0/nestjs-libraries/services/payment/payment.providers';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { uniqBy } from 'lodash';
import { SubscriptionTier } from '@prisma/client';
import { Post0BatchRepository } from './post0-batch.repository';
import { Post0ReferralRepository } from './post0-referral.repository';

dayjs.extend(utc);

type Subscription = {
  store?: string;
  gives_access?: boolean;
  current_period_ends_at?: number | null;
  entitlements?: { items?: Array<{ id?: string }> };
};

@Injectable()
export class Post0AccessService {
  constructor(
    private batches: Post0BatchRepository,
    private subscriptions: SubscriptionRepository,
    private referrals: Post0ReferralRepository
  ) {}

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

  // Extra free videos a month for each invited workspace that publishes a
  // post, and for that workspace too, up to the cap. 0 turns invites off.
  referralBonus() {
    const perFriend = Number(process.env.POST0_REFERRAL_BONUS_VIDEOS ?? 2);
    const max = Number(process.env.POST0_REFERRAL_MAX_BONUS_VIDEOS ?? 6);
    return {
      perFriend: Number.isFinite(perFriend) && perFriend > 0 ? perFriend : 0,
      max: Number.isFinite(max) && max > 0 ? max : 0,
    };
  }

  // The monthly free videos of this workspace: the base plus invite bonus.
  // A failed bonus lookup falls back to the base, so it can't block a save
  // or a publish the base quota allows.
  async freeVideosFor(organizationId: string) {
    try {
      return this.freeVideosPerMonth() + (await this.referral(organizationId)).bonus;
    } catch (error) {
      console.error(`Could not load the invite bonus of ${organizationId}:`, error);
      return this.freeVideosPerMonth();
    }
  }

  async referral(organizationId: string) {
    const { perFriend, max } = this.referralBonus();
    if (!perFriend || !max) {
      return { perFriend: 0, max: 0, joined: 0, posted: 0, bonus: 0 };
    }
    const { joined, posted, invitedAndPosted } = await this.referrals.stats(organizationId);
    return {
      perFriend,
      max,
      joined,
      posted,
      bonus: Math.min(max, perFriend * (posted + (invitedAndPosted ? 1 : 0))),
    };
  }

  async referralCode(organizationId: string) {
    return this.referrals.getOrCreateCode(organizationId);
  }

  // Called after a sign-up with the code its invite link carried. Never
  // throws: a bad code must not break the sign-up.
  async attachReferral(organizationId: string | undefined, code: unknown) {
    if (!organizationId || typeof code !== 'string' || !/^[A-Za-z0-9]{1,32}$/.test(code)) {
      return null;
    }
    try {
      return await this.referrals.attach(organizationId, code);
    } catch (error) {
      console.error(`Could not attach referral to ${organizationId}:`, error);
      return null;
    }
  }

  // Videos counted against the free quota in the current UTC month.
  async usage(organizationId: string, now = new Date()) {
    this.assertEnabled();
    return {
      used: await this.batches.countVideos(organizationId, now),
      limit: await this.freeVideosFor(organizationId),
    };
  }

  // True when every UTC month the dates fall in has room for one more video.
  // excludeBatchIds are the saves or Post0 batches being edited, so an edit
  // is not a new video.
  async withinFreeQuota(organizationId: string, dates: Date[], excludeBatchIds: string[] = []) {
    const limit = await this.freeVideosFor(organizationId);
    for (const date of uniqBy(dates, (item) => dayjs.utc(item).format('YYYY-MM'))) {
      if ((await this.batches.countVideos(organizationId, date, excludeBatchIds)) >=
          limit) return false;
    }
    return true;
  }

  // The plan a workspace is on, whichever store it pays through. The caller
  // passes the workspace's subscription row, if it has one.
  async planTier(
    organizationId: string,
    subscription: { subscriptionTier?: SubscriptionTier } | null
  ) {
    if (subscription?.subscriptionTier) return subscription.subscriptionTier;
    // Post0 sells its plans through RevenueCat, so a server without a Stripe
    // key still has Free workspaces.
    if (this.enabled()) {
      return (await this.revenueCatPlan(organizationId)) !== 'free' ? 'PRO' : 'FREE';
    }
    return process.env.STRIPE_PUBLISHABLE_KEY ? 'FREE' : 'PRO';
  }

  async hasActivePro(organizationId: string): Promise<boolean> {
    return (await this.workspacePlan(organizationId)) !== 'free';
  }

  async displayPlan(organizationId: string) {
    try {
      return await this.workspacePlan(organizationId);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) return 'unavailable';
      throw error;
    }
  }

  async workspacePlan(organizationId: string): Promise<'stripe' | 'apple' | 'free'> {
    this.assertEnabled();
    const subscription = await this.subscriptions.getSubscriptionByOrganizationId(organizationId);
    if (subscription?.provider === STRIPE_PROVIDER) return 'stripe';
    return this.revenueCatPlan(organizationId);
  }

  async revenueCatPlan(organizationId: string): Promise<'stripe' | 'apple' | 'free'> {
    const environment = process.env.POST0_REVENUECAT_ENVIRONMENT || 'production';
    const plan = await this.lookupPlan(organizationId, environment);
    // Only an explicitly configured test workspace may use App Store sandbox
    // purchases on the live API. A real subscription always takes precedence.
    if (plan !== 'free' || environment !== 'production' || !organizationId ||
        organizationId !== process.env.POST0_APPLE_SANDBOX_WORKSPACE_ID?.trim()) {
      return plan;
    }
    const sandbox = await this.lookupPlan(organizationId, 'sandbox');
    return sandbox === 'apple' ? 'apple' : 'free';
  }

  private async lookupPlan(organizationId: string, environment: string): Promise<'stripe' | 'apple' | 'free'> {
    const customer = encodeURIComponent('workspace:' + organizationId);
    this.assertEnabled();
    const key = process.env.POST0_REVENUECAT_SECRET_KEY;
    const project = process.env.POST0_REVENUECAT_PROJECT_ID;
    const entitlement = process.env.POST0_REVENUECAT_ENTITLEMENT_ID;
    if (!key || !project || !entitlement || !['production', 'sandbox'].includes(environment)) {
      throw new ServiceUnavailableException('Post0 subscription verification is not configured.');
    }

    let url: string | null =
      `https://api.revenuecat.com/v2/projects/${encodeURIComponent(project)}` +
      `/customers/${customer}/subscriptions?environment=${environment}&limit=100`;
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
      if (response.status === 404) return 'free';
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
      const active = body.items.find((item) =>
        item.gives_access === true &&
        typeof item.current_period_ends_at === 'number' &&
        item.current_period_ends_at > Date.now() &&
        item.entitlements?.items?.some((entry) => entry.id === entitlement)
      );
      if (active) return active.store === 'app_store' ? 'apple' : 'stripe';
      if (!body.next_page) return 'free';
      const next = new URL(body.next_page, 'https://api.revenuecat.com');
      if (next.origin !== 'https://api.revenuecat.com' ||
          next.pathname !== `/v2/projects/${encodeURIComponent(project)}/customers/${customer}/subscriptions`) {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      next.searchParams.set('environment', environment);
      url = next.toString();
    }
    throw new ServiceUnavailableException('Could not verify Post0 subscription.');
  }
}
