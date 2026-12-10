import { ServiceUnavailableException } from '@nestjs/common';
import { Post0AccessService } from './post0-access.service';

describe('Post0AccessService', () => {
  const original = { ...process.env };
  const originalFetch = global.fetch;
  const service = new Post0AccessService({} as any);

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

  describe('withinFreeQuota', () => {
    // videos already used per UTC month
    const quota = (used: Record<string, number>) => {
      const batches = {
        countVideos: jest.fn(async (_org: string, date: Date) =>
          used[date.toISOString().slice(0, 7)] || 0
        ),
      };
      return { service: new Post0AccessService(batches as any), batches };
    };

    it('allows five videos a month by default', async () => {
      expect(await quota({ '2026-12': 4 }).service.withinFreeQuota('org-1', [new Date('2026-12-10T12:00:00Z')])).toBe(true);
      expect(await quota({ '2026-12': 5 }).service.withinFreeQuota('org-1', [new Date('2026-12-10T12:00:00Z')])).toBe(false);
    });

    it('reads the monthly limit from POST0_FREE_VIDEOS_PER_MONTH', async () => {
      process.env.POST0_FREE_VIDEOS_PER_MONTH = '7';
      expect(await quota({ '2026-12': 6 }).service.withinFreeQuota('org-1', [new Date('2026-12-10T12:00:00Z')])).toBe(true);
      expect(await quota({ '2026-12': 7 }).service.withinFreeQuota('org-1', [new Date('2026-12-10T12:00:00Z')])).toBe(false);
    });

    it('gives each UTC calendar month its own quota', async () => {
      const { service, batches } = quota({ '2026-12': 5 });
      expect(await service.withinFreeQuota('org-1', [new Date('2027-01-01T00:00:00Z')])).toBe(true);
      expect(await service.withinFreeQuota('org-1', [new Date('2026-12-31T23:59:59Z')])).toBe(false);
      expect(await service.withinFreeQuota('org-1', [
        new Date('2027-01-02T10:00:00Z'),
        new Date('2026-12-31T23:00:00Z'),
      ])).toBe(false);
      expect(batches.countVideos).toHaveBeenCalledWith('org-1', new Date('2027-01-01T00:00:00Z'), []);
    });

    it('checks each month the dates touch once', async () => {
      const { service, batches } = quota({});
      const date = new Date('2026-12-10T12:00:00Z');
      await service.withinFreeQuota('org-1', [date, date, new Date('2026-12-20T12:00:00Z')], ['batch-1']);
      expect(batches.countVideos.mock.calls).toEqual([['org-1', date, ['batch-1']]]);
    });

    it('reports the videos used this month against the limit', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-10T12:00:00Z'));
      try {
        expect(await quota({ '2026-12': 3 }).service.usage('org-1')).toEqual({ used: 3, limit: 5 });
      } finally {
        jest.useRealTimers();
      }
    });

    it('reports no usage while Post0 is off', async () => {
      process.env.POST0_ENABLED = 'false';
      await expect(quota({}).service.usage('org-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });
});
