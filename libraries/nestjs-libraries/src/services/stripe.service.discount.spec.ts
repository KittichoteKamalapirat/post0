const update = jest.fn();
const chargesList = jest.fn();
const subscriptionsList = jest.fn();

jest.mock('stripe', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    charges: { list: chargesList },
    subscriptions: { list: subscriptionsList, update },
  })),
}));
jest.mock('@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service', () => ({}));
jest.mock('@post0/nestjs-libraries/database/prisma/organizations/organization.service', () => ({}));
jest.mock('@post0/nestjs-libraries/database/prisma/users/users.service', () => ({}));
jest.mock('@post0/nestjs-libraries/track/track.service', () => ({}));

import { StripeService } from './stripe.service';

describe('StripeService retention discount', () => {
  const env = process.env;
  const service = new StripeService({} as any, {} as any, {} as any, {} as any);
  const org = { paymentId: 'cus_1' } as any;
  const subscription = (interval: string, discounts: unknown[] = []) => ({
    data: [
      {
        id: 'sub_1',
        status: 'active',
        discounts,
        items: { data: [{ price: { recurring: { interval } } }] },
      },
    ],
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...env, STRIPE_DISCOUNT_ID: 'coupon_1' };
    chargesList.mockResolvedValue({ data: [{ amount: 2900 }] });
  });
  afterAll(() => {
    process.env = env;
  });

  it('applies the coupon to a monthly plan without one', async () => {
    subscriptionsList.mockResolvedValue(subscription('month'));

    await expect(service.applyDiscount(org)).resolves.toBe(true);
    expect(update).toHaveBeenCalledWith('sub_1', {
      discounts: [{ coupon: 'coupon_1' }],
    });
  });

  it.each([
    ['a yearly plan', subscription('year')],
    ['a plan that already has a discount', subscription('month', [{ id: 'di_1' }])],
  ])('leaves %s unchanged', async (_name, list) => {
    subscriptionsList.mockResolvedValue(list);

    await expect(service.applyDiscount(org)).resolves.toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('leaves a customer without a paid charge unchanged', async () => {
    chargesList.mockResolvedValue({ data: [] });
    subscriptionsList.mockResolvedValue(subscription('month'));

    await expect(service.applyDiscount(org)).resolves.toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});
