import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SeoCreditsService } from './seo.credits.service';
import {
  BuySeoCreditsDto,
  ConfirmSeoCreditsDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { ledger } from '@post0/nestjs-libraries/database/prisma/subscriptions/credit.memory';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);
jest.mock('@post0/nestjs-libraries/services/payment/payment.service', () => ({
  PaymentService: class {},
}));

const org = { id: 'org', post0Guest: false } as any;
const user = {
  id: 'user',
  email: 'buyer@example.test',
  post0Guest: false,
} as any;
const status = (code: number) => ({ status: code });

const setup = () => {
  const { service: subscriptions } = ledger();
  const provider = {
    buyCredits: jest.fn(async () => ({ url: 'https://pay.test/cs_1' })),
    confirmCredits: jest.fn(async () => ({ paid: true, added: true })),
  };
  const platforms: string[] = [];
  const service = new SeoCreditsService(subscriptions, {
    getDefaultProvider: (platform: string) => {
      platforms.push(platform);
      return provider;
    },
  } as any);
  const bought = (session: string, organizationId = 'org') =>
    subscriptions.addCreditPurchase({
      organizationId,
      type: 'seo_credits',
      packId: 'seo_small',
      credits: 500,
      amount: 900,
      currency: 'usd',
      stripeSessionId: session,
      stripePaymentIntentId: `pi_${session}`,
    });

  return { service, provider, platforms, bought };
};

describe('SEO credit packs', () => {
  beforeEach(() => {
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.POST0_SEO_PACKS_ENABLED = 'true';
  });
  afterEach(() => {
    delete process.env.POST0_SEO_ENABLED;
    delete process.env.POST0_SEO_PACKS_ENABLED;
  });

  const without = (env: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return setup();
  };

  it.each([
    ['the packs switch', { POST0_SEO_PACKS_ENABLED: undefined }],
    ['the SEO switch', { POST0_SEO_ENABLED: undefined }],
    ['a packs switch that is not "true"', { POST0_SEO_PACKS_ENABLED: '1' }],
  ])('sells nothing without %s', async (_, env) => {
    const { service, provider } = without(env);

    await expect(service.list('org')).rejects.toMatchObject(status(404));
    await expect(service.buy(org, user, 'seo_small')).rejects.toMatchObject(
      status(404)
    );
    expect(provider.buyCredits).not.toHaveBeenCalled();
  });

  // a checkout opened while packs were sold can be paid after they stop
  it('still confirms a paid checkout once packs are no longer sold', async () => {
    const { service, provider } = without({
      POST0_SEO_PACKS_ENABLED: undefined,
    });

    await expect(service.confirm('org', 'cs_1')).resolves.toEqual({
      paid: true,
      added: true,
    });
    expect(provider.confirmCredits).toHaveBeenCalledWith('org', 'cs_1');
  });

  it('confirms nothing without the SEO switch', async () => {
    const { service, provider } = without({ POST0_SEO_ENABLED: undefined });

    await expect(service.confirm('org', 'cs_1')).rejects.toMatchObject(
      status(404)
    );
    expect(provider.confirmCredits).not.toHaveBeenCalled();
  });

  it('lists the packs and what this workspace bought, newest first', async () => {
    const { service, bought } = setup();
    await bought('one');
    await bought('two');
    await bought('theirs', 'other');

    const listed = await service.list('org');

    expect(listed.packs).toEqual([
      { id: 'seo_small', credits: 500, price: 9 },
      { id: 'seo_large', credits: 2000, price: 29 },
    ]);
    expect(listed.purchases).toHaveLength(2);
    expect(listed.purchases[0]).toEqual({
      id: 'purchase-2',
      credits: 500,
      removedCredits: 0,
      amount: 900,
      currency: 'usd',
      status: 'paid',
      createdAt: expect.any(Date),
    });
    expect((await service.list('nobody')).purchases).toEqual([]);
  });

  it('opens the checkout of the chosen pack on the web provider', async () => {
    const { service, provider, platforms } = setup();

    await expect(service.buy(org, user, 'seo_large')).resolves.toEqual({
      url: 'https://pay.test/cs_1',
    });

    expect(platforms).toEqual(['web']);
    expect(provider.buyCredits).toHaveBeenCalledWith(
      'org',
      {
        type: 'seo_credits',
        id: 'seo_large',
        credits: 2000,
        price: 29,
        name: '2,000 SEO credits',
      },
      '/seo',
      'buyer@example.test'
    );
  });

  it('sells nothing to a guest or for a pack that is not on sale', async () => {
    const { service, provider } = setup();

    await expect(
      service.buy({ ...org, post0Guest: true }, user, 'seo_small')
    ).rejects.toMatchObject(status(403));
    await expect(
      service.buy(org, { ...user, post0Guest: true }, 'seo_small')
    ).rejects.toMatchObject(status(403));
    await expect(service.buy(org, user, 'seo_huge')).rejects.toMatchObject(
      status(404)
    );
    expect(provider.buyCredits).not.toHaveBeenCalled();
  });

  it('confirms a checkout for this workspace only', async () => {
    const { service, provider } = setup();

    await expect(service.confirm('org', 'cs_1')).resolves.toEqual({
      paid: true,
      added: true,
    });
    expect(provider.confirmCredits).toHaveBeenCalledWith('org', 'cs_1');
  });

  it.each([
    [BuySeoCreditsDto, { pack: 'seo_small' }, 0],
    [BuySeoCreditsDto, { pack: 'seo_huge' }, 1],
    [BuySeoCreditsDto, {}, 1],
    [ConfirmSeoCreditsDto, { session: 'cs_test_a1B2' }, 0],
    [ConfirmSeoCreditsDto, { session: '../customers/cus_1' }, 1],
    [ConfirmSeoCreditsDto, { session: `cs_${'a'.repeat(300)}` }, 1],
    [ConfirmSeoCreditsDto, {}, 1],
  ])('checks what %p is sent: %j', async (dto, body, problems) => {
    expect(await validate(plainToInstance(dto as any, body))).toHaveLength(
      problems
    );
  });
});
