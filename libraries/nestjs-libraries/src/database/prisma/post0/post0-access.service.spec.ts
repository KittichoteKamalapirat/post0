import { ServiceUnavailableException } from '@nestjs/common';
import { Post0AccessService } from './post0-access.service';

describe('Post0AccessService', () => {
  const original = { ...process.env };
  const originalFetch = global.fetch;
  const service = new Post0AccessService();

  beforeEach(() => {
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

    expect(await service.hasActivePro('user-1')).toBe(true);
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toContain('/customers/user-1/subscriptions?environment=sandbox');
    expect(options.headers.Authorization).toBe('Bearer test-secret');
  });

  it('denies expired, unrelated, and missing subscriptions', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [
        { gives_access: true, current_period_ends_at: Date.now() - 1, entitlements: { items: [{ id: 'entl_pro' }] } },
        { gives_access: true, current_period_ends_at: Date.now() + 86_400_000, entitlements: { items: [{ id: 'other' }] } },
      ] }),
    });
    expect(await service.hasActivePro('user-1')).toBe(false);
    global.fetch = jest.fn().mockResolvedValue({ status: 404, ok: false });
    expect(await service.hasActivePro('user-1')).toBe(false);
  });

  it('fails closed when verification is unavailable', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'));
    await expect(service.hasActivePro('user-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    delete process.env.POST0_REVENUECAT_SECRET_KEY;
    await expect(service.hasActivePro('user-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
