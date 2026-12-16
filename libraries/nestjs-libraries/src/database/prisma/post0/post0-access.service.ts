import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import { SubscriptionRepository } from '../subscriptions/subscription.repository';

type Subscription = {
  gives_access?: boolean;
  current_period_ends_at?: number | null;
  entitlements?: { items?: Array<{ id?: string }> };
};

@Injectable()
export class Post0AccessService {
  constructor(private readonly subscriptions: SubscriptionRepository) {}

  enabled() {
    return process.env.POST0_ENABLED === 'true';
  }

  assertEnabled() {
    if (!this.enabled()) {
      throw new ServiceUnavailableException('Post0 publishing is not configured.');
    }
  }

  async hasActivePro(organizationId: string): Promise<boolean> {
    return (await this.workspacePlan(organizationId)) !== 'free';
  }

  async workspacePlan(organizationId: string): Promise<'stripe' | 'apple' | 'free'> {
    this.assertEnabled();
    const existing = await this.subscriptions.getSubscriptionByOrganizationId(organizationId);
    if (existing) return 'stripe';
    return await this.hasApplePro(organizationId) ? 'apple' : 'free';
  }

  async displayPlan(organizationId: string) {
    try {
      return await this.workspacePlan(organizationId);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) return 'unavailable';
      throw error;
    }
  }

  async hasApplePro(organizationId: string): Promise<boolean> {
    this.assertEnabled();
    const customer = encodeURIComponent('workspace:' + organizationId);
    const key = process.env.POST0_REVENUECAT_SECRET_KEY;
    const project = process.env.POST0_REVENUECAT_PROJECT_ID;
    const entitlement = process.env.POST0_REVENUECAT_ENTITLEMENT_ID;
    const environment = process.env.POST0_REVENUECAT_ENVIRONMENT || 'production';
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
          next.pathname !== `/v2/projects/${encodeURIComponent(project)}/customers/${customer}/subscriptions`) {
        throw new ServiceUnavailableException('Could not verify Post0 subscription.');
      }
      next.searchParams.set('environment', environment);
      url = next.toString();
    }
    throw new ServiceUnavailableException('Could not verify Post0 subscription.');
  }
}
