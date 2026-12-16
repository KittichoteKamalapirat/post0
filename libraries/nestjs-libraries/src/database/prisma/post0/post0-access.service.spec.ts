import { ServiceUnavailableException } from '@nestjs/common';
import { Post0AccessService } from './post0-access.service';

describe('Post0AccessService', () => {
  const original = { ...process.env };
  const originalFetch = global.fetch;
  const getSubscriptionByOrganizationId = jest.fn();
  const service = new Post0AccessService({ getSubscriptionByOrganizationId } as never);

  beforeEach(() => {
    getSubscriptionByOrganizationId.mockReset().mockResolvedValue(null);
    process.env.POST0_ENABLED = 'true';
    process.env.POST0_REVENUECAT_SECRET_KEY = 'test-secret';
    process.env.POST0_REVENUECAT_PROJECT_ID = 'proj_test';
    process.env.POST0_REVENUECAT_ENTITLEMENT_ID = 'entl_pro';
    process.env.POST0_REVENUECAT_ENVIRONMENT = 'sandbox';
  });

  afterEach(() => {
    process.env = { ...original };
    global.fetch = originalFetch;
  });

  it('keeps access through the paid-through date after renewal is canceled', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{
        gives_access: true,
        auto_renewal_status: 'will_not_renew',
        current_period_ends_at: Date.now() + 86_400_000,
        entitlements: { items: [{ id: 'entl_pro' }] },
      }] }),
    });

    expect(await service.hasActivePro('org-1')).toBe(true);
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toContain('/customers/workspace%3Aorg-1/subscriptions?environment=sandbox');
    expect(options.headers.Authorization).toBe('Bearer test-secret');
  });

  it('shares paid web access within just the subscribed workspace', async () => {
    getSubscriptionByOrganizationId.mockImplementation(async id => id === 'paid' ? { subscriptionTier: 'PRO' } : null);
    global.fetch = jest.fn().mockResolvedValue({ status: 404, ok: false });
    expect(await service.workspacePlan('paid')).toBe('stripe');
    expect(await service.hasActivePro('paid')).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await service.workspacePlan('other')).toBe('free');
  });

  it('marks verification failures unavailable without granting access', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    expect(await service.displayPlan('org')).toBe('unavailable');
    await expect(service.hasActivePro('org')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('denies expired, unrelated, and missing subscriptions', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [
        { gives_access: true, current_period_ends_at: Date.now() - 1, entitlements: { items: [{ id: 'entl_pro' }] } },
        { gives_access: true, current_period_ends_at: Date.now() + 86_400_000, entitlements: { items: [{ id: 'other' }] } },
      ] }),
    });
    expect(await service.hasActivePro('org-1')).toBe(false);
    global.fetch = jest.fn().mockResolvedValue({ status: 404, ok: false });
    expect(await service.hasActivePro('org-1')).toBe(false);
  });

  it('fails closed when verification is unavailable', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'));
    await expect(service.hasActivePro('org-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    delete process.env.POST0_REVENUECAT_SECRET_KEY;
    await expect(service.hasActivePro('org-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
