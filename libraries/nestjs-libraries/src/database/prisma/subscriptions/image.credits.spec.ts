import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { ServiceUnavailableException } from '@nestjs/common';
import { ledger } from './credit.memory';

dayjs.extend(utc);

const org = { id: 'org' } as any;

const setup = (planTier: () => Promise<string>, enabled = true) => {
  const made = ledger({ enabled: () => enabled, planTier });
  jest
    .spyOn(made.service, 'getSubscriptionByOrganizationId')
    .mockResolvedValue(null as any);
  const draw = jest.fn(async () => 'picture');
  const use = (count: number, id = 'org') =>
    Promise.allSettled(
      Array.from({ length: count }, () => made.service.useImageCredit(id, draw))
    );
  return { ...made, draw, use };
};

describe('AI images of a month', () => {
  it.each([
    ['FREE', 5, 'You have used your 5 free AI images this month. Pro has 300 a month.'],
    ['PRO', 300, 'You have used your 300 AI images this month. You get new ones on the 1st.'],
  ])('stop on %s after %s', async (tier, limit, message) => {
    const { service, credits, draw, use } = setup(async () => tier);
    for (let i = 0; i < limit; i++) await service.useImageCredit('org', draw);

    await expect(service.useImageCredit('org', draw)).rejects.toMatchObject({
      status: 429,
      message,
    });
    expect(draw).toHaveBeenCalledTimes(limit);
    expect(credits).toHaveLength(limit);
    await expect(service.checkCredits(org)).resolves.toEqual({ credits: 0 });
    // another workspace has its own
    expect((await use(1, 'other'))[0].status).toBe('fulfilled');
  });

  it('can not be passed by asking for many at once', async () => {
    const { draw, use } = setup(async () => 'FREE');
    await use(20);
    expect(draw.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it('come back in a new month', async () => {
    const { service, credits, draw, use } = setup(async () => 'FREE');
    for (let i = 0; i < 5; i++) await service.useImageCredit('org', draw);
    for (const row of credits) {
      row.createdAt = dayjs.utc().startOf('month').subtract(1, 'minute').toDate();
    }
    await expect(service.checkCredits(org)).resolves.toEqual({ credits: 5 });
    expect((await use(1))[0].status).toBe('fulfilled');
  });

  it('are not charged for a picture that failed', async () => {
    const { service, credits } = setup(async () => 'FREE');
    await expect(
      service.useImageCredit('org', async () => {
        throw new Error('no picture');
      })
    ).rejects.toThrow('no picture');
    expect(credits).toHaveLength(0);
  });

  it('are not made while the plan cannot be looked up', async () => {
    const { credits, draw, use } = setup(async () => {
      throw new ServiceUnavailableException();
    });
    expect((await use(1))[0].status).toBe('rejected');
    expect(draw).not.toHaveBeenCalled();
    expect(credits).toHaveLength(0);
  });

  it('have no limit on an install without Post0 plans', async () => {
    const { draw, use } = setup(async () => 'PRO', false);
    await use(8);
    expect(draw).toHaveBeenCalledTimes(8);
  });
});
