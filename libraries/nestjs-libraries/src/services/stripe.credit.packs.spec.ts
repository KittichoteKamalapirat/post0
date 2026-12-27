import dayjs from 'dayjs';
import { StripeService } from './stripe.service';
import { creditPacks } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';
import { ledger } from '@post0/nestjs-libraries/database/prisma/subscriptions/credit.memory';

// the Stripe API, only what these paths call
jest.mock('stripe', () => {
  const api = {
    checkout: { sessions: { create: jest.fn(), retrieve: jest.fn() } },
    paymentIntents: { retrieve: jest.fn() },
    customers: { create: jest.fn() },
    subscriptions: { list: jest.fn() },
    charges: { list: jest.fn() },
    invoices: { retrieve: jest.fn() },
  };
  return {
    __esModule: true,
    default: jest.fn(function () {
      return api;
    }),
    api,
  };
});
const { api } = jest.requireMock('stripe');
jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));
const { captureException } = jest.requireMock('@sentry/nestjs');
// the pause between two tries of a write
jest.mock('@post0/helpers/utils/timer', () => ({
  timer: jest.fn(async () => {}),
}));

const TYPE = 'seo_credits';
const BUYER = 'buyer@example.test';
const PACK = {
  type: TYPE,
  id: 'seo_small',
  credits: 500,
  price: 9,
  name: '500 SEO credits',
};

// a paid checkout of the small pack, as Stripe sends it
const session = (over: Record<string, any> = {}) => ({
  id: 'cs_1',
  object: 'checkout.session',
  mode: 'payment',
  payment_status: 'paid',
  payment_intent: 'pi_1',
  currency: 'usd',
  currency_conversion: null as null | Record<string, any>,
  amount_subtotal: 900,
  amount_total: 900,
  metadata: {
    service: 'post0',
    kind: 'credit_pack',
    organizationId: 'org',
    creditType: TYPE,
    packId: 'seo_small',
    credits: '500',
    amount: '900',
  },
  ...over,
});

const event = (type: string, object: unknown) =>
  ({ id: 'evt_1', type, data: { object } } as any);
const completed = (object: unknown = session()) =>
  event('checkout.session.completed', object);

const setup = () => {
  const { service: subscriptions, purchases } = ledger();
  const organizations = {
    getOrgById: jest.fn(async (id: string) => ({
      id,
      name: 'Acme',
      paymentId: 'cus_1',
    })),
    getTeam: jest.fn(),
  };
  const stripe = new StripeService(
    subscriptions,
    organizations as any,
    {} as any,
    {} as any
  );
  const extra = async (org = 'org') =>
    (await subscriptions.extraCredits(org, dayjs(0), TYPE)).extra;

  return { stripe, subscriptions, purchases, organizations, extra };
};

describe('buying a pack of credits', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    api.paymentIntents.retrieve.mockResolvedValue({
      latest_charge: { amount: 900, amount_refunded: 0 },
    });
    api.subscriptions.list.mockResolvedValue({ data: [] });
    process.env.FRONTEND_URL = 'https://app.test';
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.FRONTEND_URL;
  });

  it('opens one payment on the workspace’s own Stripe customer', async () => {
    const { stripe } = setup();
    api.checkout.sessions.create.mockResolvedValue({
      url: 'https://pay.test/cs_1',
    });

    await expect(
      stripe.buyCredits('org', PACK, '/seo', BUYER)
    ).resolves.toEqual({
      url: 'https://pay.test/cs_1',
    });

    const metadata = {
      service: 'post0',
      kind: 'credit_pack',
      organizationId: 'org',
      creditType: TYPE,
      packId: 'seo_small',
      credits: '500',
      amount: '900',
    };
    expect(api.checkout.sessions.create).toHaveBeenCalledWith({
      customer: 'cus_1',
      mode: 'payment',
      success_url:
        'https://app.test/seo?pack=success&session={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://app.test/seo',
      metadata,
      payment_intent_data: { metadata },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: 900,
            product_data: { name: '500 SEO credits' },
          },
        },
      ],
    });
    expect(api.customers.create).not.toHaveBeenCalled();
  });

  it('credits a paid pack once, however often the event comes', async () => {
    const { stripe, purchases, extra } = setup();

    await Promise.all([
      stripe.processWebhook(completed()),
      stripe.processWebhook(completed()),
    ]);
    await expect(stripe.processWebhook(completed())).resolves.toEqual({
      ok: true,
    });
    await stripe.processWebhook(
      event('checkout.session.async_payment_succeeded', session())
    );

    expect(await extra()).toBe(500);
    expect(purchases).toEqual([
      expect.objectContaining({
        organizationId: 'org',
        packId: 'seo_small',
        credits: 500,
        amount: 900,
        currency: 'usd',
        stripeSessionId: 'cs_1',
        stripePaymentIntentId: 'pi_1',
        status: 'paid',
      }),
    ]);
  });

  it('waits for a delayed payment to succeed', async () => {
    const { stripe, extra } = setup();

    await stripe.processWebhook(
      completed(session({ payment_status: 'unpaid' }))
    );
    expect(await extra()).toBe(0);

    await stripe.processWebhook(
      event('checkout.session.async_payment_succeeded', session())
    );
    expect(await extra()).toBe(500);
  });

  describe('a pack list that changes while a checkout is open', () => {
    const listed = [...creditPacks.seo_credits];
    afterEach(() => {
      creditPacks.seo_credits = [...listed];
    });

    // the checkout a buyer opened, as Stripe sends it once they paid
    const opened = async (stripe: StripeService, pack = PACK) => {
      api.checkout.sessions.create.mockResolvedValue({ url: 'https://pay' });
      await stripe.buyCredits('org', pack, '/seo', BUYER);
      const [{ metadata, line_items }] =
        api.checkout.sessions.create.mock.calls.at(-1);
      const amount = line_items[0].price_data.unit_amount;
      return session({
        metadata,
        amount_subtotal: amount,
        amount_total: amount,
      });
    };

    it.each([
      [
        'a higher price',
        [{ id: 'seo_small', credits: 500, price: 12 }],
      ],
      ['the pack gone', [{ id: 'seo_medium', credits: 1000, price: 17 }]],
      ['fewer credits', [{ id: 'seo_small', credits: 400, price: 9 }]],
      ['no packs at all', []],
    ])('credits what was paid for after %s', async (_, packs) => {
      const { stripe, purchases, extra } = setup();
      const paid = await opened(stripe);
      creditPacks.seo_credits = packs;

      await stripe.processWebhook(completed(paid));

      expect(await extra()).toBe(500);
      expect(purchases[0]).toMatchObject({
        packId: 'seo_small',
        credits: 500,
        amount: 900,
      });
    });

    it('takes a price with cents as whole minor units', async () => {
      const { stripe, extra } = setup();
      const pack = { ...PACK, price: 19.99 };
      creditPacks.seo_credits = [pack];

      const paid = await opened(stripe, pack);
      await stripe.processWebhook(completed(paid));

      expect(paid.amount_subtotal).toBe(1999);
      expect(paid.metadata).toMatchObject({ amount: '1999' });
      expect(await extra()).toBe(500);
    });
  });

  // a checkout opened before the price was written on it
  describe('a checkout without its price', () => {
    const { amount: _, ...metadata } = session().metadata;

    it('is credited from the list when the price still matches', async () => {
      const { stripe, extra } = setup();

      await stripe.processWebhook(
        completed(session({ metadata: { ...metadata, credits: '999999' } }))
      );

      expect(await extra()).toBe(500);
    });

    it.each([
      ['another price', { amount_subtotal: 100, amount_total: 100 }],
      ['a pack we do not sell', { metadata: { ...metadata, packId: 'x' } }],
    ])('credits nothing for %s', async (_, over) => {
      const { stripe, purchases } = setup();

      await stripe.processWebhook(
        completed(session({ metadata, ...over }))
      );

      expect(purchases).toEqual([]);
    });
  });

  it('takes a local currency shown on an older API version', async () => {
    const { stripe, purchases } = setup();

    await stripe.processWebhook(
      completed(
        session({
          currency: 'thb',
          amount_subtotal: 32000,
          amount_total: 32000,
          currency_conversion: {
            source_currency: 'usd',
            amount_subtotal: 900,
            amount_total: 900,
          },
        })
      )
    );

    expect(purchases[0]).toMatchObject({ amount: 900, currency: 'usd' });
  });

  it('adds tax on top of the price without refusing it', async () => {
    const { stripe, purchases } = setup();

    await stripe.processWebhook(completed(session({ amount_total: 963 })));

    expect(purchases[0]).toMatchObject({ amount: 963, credits: 500 });
  });

  const meta = (over: Record<string, any>) => ({
    metadata: { ...session().metadata, ...over },
  });

  it.each([
    ['paid too little', { amount_total: 100 }],
    ['another price', { amount_subtotal: 100, amount_total: 100 }],
    ['another currency', { currency: 'jpy' }],
    ['no amount', { amount_subtotal: null, amount_total: null }],
    ['no pack', meta({ packId: '' })],
    ['a price that is not the one paid', meta({ amount: '1200' })],
    ['a price that is no number', meta({ amount: 'nine dollars' })],
    ['no credits', meta({ credits: '0' })],
    ['a negative number of credits', meta({ credits: '-500' })],
    ['half a credit', meta({ credits: '500.5' })],
    ['credits that are no number', meta({ credits: 'Infinity' })],
    ['more credits than any pack holds', meta({ credits: '1000000000' })],
    ['a type we do not sell', meta({ creditType: 'create_credits' })],
    ['a type that is no list', meta({ creditType: '__proto__' })],
    ['no workspace', meta({ organizationId: '' })],
    ['another service', meta({ service: 'elsewhere' })],
    ['another kind of checkout', meta({ kind: 'donation' })],
    ['no metadata', { metadata: null }],
    ['a subscription checkout', { mode: 'subscription' }],
  ])('credits nothing for %s', async (_, over) => {
    const { stripe, purchases } = setup();

    await expect(
      stripe.processWebhook(completed(session(over)))
    ).resolves.toEqual({ ok: true });

    expect(purchases).toEqual([]);
  });

  it('logs a price it refuses', async () => {
    const { stripe } = setup();

    await stripe.processWebhook(completed(session({ amount_total: 100 })));

    expect(console.error).toHaveBeenCalledWith(
      'stripe_credit_pack_refused',
      expect.objectContaining({ session: 'cs_1', total: 100 })
    );
  });

  it.each([
    'checkout.session.completed',
    'checkout.session.async_payment_succeeded',
    'charge.refunded',
    'charge.dispute.closed',
  ])('never throws on a broken %s', async (type) => {
    const { stripe, purchases } = setup();

    for (const data of [
      undefined,
      null,
      {},
      { object: null },
      { object: 'text' },
      { object: { metadata: 'text', status: 'lost' } },
      { object: { metadata: { service: 'post0', kind: 'credit_pack' } } },
    ]) {
      await expect(
        stripe.processWebhook({ id: 'evt', type, data } as any)
      ).resolves.toEqual({ ok: true });
    }

    expect(purchases).toEqual([]);
  });

  it('never throws when the database or Stripe fails', async () => {
    const { stripe, subscriptions, extra } = setup();
    const add = jest
      .spyOn(subscriptions, 'addCreditPurchase')
      .mockRejectedValue(new Error('database down'));
    const refund = jest
      .spyOn(subscriptions, 'refundCreditPurchase')
      .mockRejectedValue(new Error('database down'));

    await expect(stripe.processWebhook(completed())).resolves.toEqual({
      ok: true,
    });
    await expect(
      stripe.processWebhook(
        event('charge.refunded', {
          payment_intent: 'pi_1',
          amount: 900,
          amount_refunded: 900,
          metadata: {},
        })
      )
    ).resolves.toEqual({ ok: true });
    expect(console.error).toHaveBeenCalledWith(
      'stripe_credit_pack_event_failed',
      { stripe_event_id: 'evt_1', stripe_event_type: 'charge.refunded' },
      expect.any(Error)
    );

    // the purchase is kept even when asking Stripe about refunds does not work
    add.mockRestore();
    refund.mockRestore();
    api.paymentIntents.retrieve.mockRejectedValue(new Error('down'));
    await expect(stripe.processWebhook(completed())).resolves.toEqual({
      ok: true,
    });
    expect(await extra()).toBe(500);
  });

  it('leaves subscription events as they were, also after a broken pack event', async () => {
    const { stripe, subscriptions, purchases } = setup();
    const deleted = jest
      .spyOn(subscriptions, 'deleteSubscription')
      .mockResolvedValue(undefined as never);
    const ended = (service: string) =>
      event('customer.subscription.deleted', {
        customer: 'cus_1',
        metadata: { service },
      });

    await stripe.processWebhook({ type: 'charge.refunded' } as any);
    await stripe.processWebhook(completed({ metadata: null }));
    await stripe.processWebhook(ended('another'));
    expect(deleted).not.toHaveBeenCalled();
    await stripe.processWebhook(ended('post0'));

    expect(deleted).toHaveBeenCalledWith('cus_1', 'stripe');
    // and the checkout of a subscription is still nothing to do
    await expect(
      stripe.processWebhook(
        completed(
          session({ mode: 'subscription', metadata: {}, payment_intent: null })
        )
      )
    ).resolves.toEqual({ ok: true });
    await expect(
      stripe.processWebhook(event('something.new', { metadata: {} }))
    ).resolves.toEqual({ ok: true });
    expect(purchases).toEqual([]);
  });

  describe('a write that fails', () => {
    const down = () => new Error('database down');

    it('is tried again while Stripe waits for the answer', async () => {
      const { stripe, subscriptions, extra } = setup();
      const add = jest
        .spyOn(subscriptions, 'addCreditPurchase')
        .mockRejectedValueOnce(down())
        .mockRejectedValueOnce(down());

      await expect(stripe.processWebhook(completed())).resolves.toEqual({
        ok: true,
      });

      expect(add).toHaveBeenCalledTimes(3);
      expect(await extra()).toBe(500);
      expect(captureException).not.toHaveBeenCalled();
    });

    it('is reported after three tries, and the return page adds the credits', async () => {
      const { stripe, subscriptions, purchases, extra } = setup();
      const add = jest
        .spyOn(subscriptions, 'addCreditPurchase')
        .mockRejectedValue(down());

      await expect(stripe.processWebhook(completed())).resolves.toEqual({
        ok: true,
      });

      expect(add).toHaveBeenCalledTimes(3);
      expect(purchases).toEqual([]);
      expect(captureException.mock.calls).toEqual([
        [
          expect.objectContaining({ message: 'database down' }),
          {
            extra: {
              stripeObjectId: 'cs_1',
              stripeEventType: 'checkout.session.completed',
              organizationId: 'org',
            },
          },
        ],
      ]);

      add.mockRestore();
      api.checkout.sessions.retrieve.mockResolvedValue(session());
      await expect(stripe.confirmCredits('org', 'cs_1')).resolves.toEqual({
        paid: true,
        added: true,
      });
      expect(await extra()).toBe(500);
    });

    it('of a refund is tried and reported the same way', async () => {
      const { stripe, subscriptions } = setup();
      const refund = jest
        .spyOn(subscriptions, 'refundCreditPurchase')
        .mockRejectedValue(down());

      await stripe.processWebhook(
        event('charge.refunded', {
          id: 'ch_1',
          payment_intent: 'pi_1',
          amount: 900,
          amount_refunded: 900,
          metadata: session().metadata,
        })
      );

      expect(refund).toHaveBeenCalledTimes(3);
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        extra: {
          stripeObjectId: 'ch_1',
          stripeEventType: 'charge.refunded',
          organizationId: 'org',
        },
      });
    });

    it('that is refused is reported without the buyer’s details', async () => {
      const { stripe } = setup();

      await stripe.processWebhook(
        completed(
          session({
            amount_total: 100,
            customer_details: { email: 'buyer@example.test', name: 'B' },
          })
        )
      );

      expect(captureException.mock.calls).toEqual([
        [
          expect.objectContaining({ message: 'stripe_credit_pack_refused' }),
          {
            extra: {
              stripeObjectId: 'cs_1',
              stripeEventType: 'checkout.session.completed',
              organizationId: 'org',
            },
          },
        ],
      ]);
    });
  });

  describe('a workspace Stripe has no customer for', () => {
    // a plan granted by an admin keeps a user id where the customer goes
    const granted = () => {
      const fixture = setup();
      fixture.organizations.getOrgById.mockResolvedValue({
        id: 'org',
        name: 'Acme',
        paymentId: 'b7e1c6f0-user-id',
      });
      const write = jest
        .spyOn(fixture.subscriptions, 'updateCustomerId')
        .mockResolvedValue(undefined as never);
      api.checkout.sessions.create.mockResolvedValue({ url: 'https://pay' });
      return { ...fixture, write };
    };
    const created = () => api.checkout.sessions.create.mock.calls[0][0];

    it.each([
      ['buyer@example.test', 'buyer@example.test'],
      ['buyer', 'buyer@post0.ai'],
    ])('pays with the email of %s', async (email, sent) => {
      const { stripe, write } = granted();

      await expect(
        stripe.buyCredits('org', PACK, '/seo', email)
      ).resolves.toEqual({ url: 'https://pay' });

      expect(created()).not.toHaveProperty('customer');
      expect(created().customer_email).toBe(sent);
      expect(api.customers.create).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
    });

    it('is still credited, and a refund still finds the pack', async () => {
      const { stripe, extra } = granted();
      await stripe.buyCredits('org', PACK, '/seo', BUYER);
      const { metadata } = created();

      await stripe.processWebhook(
        completed(session({ customer: null, metadata }))
      );
      expect(await extra()).toBe(500);

      await stripe.processWebhook(
        event('charge.refunded', {
          payment_intent: 'pi_1',
          customer: null,
          amount: 900,
          amount_refunded: 900,
          metadata,
        })
      );
      expect(await extra()).toBe(0);
    });

    it('gets one when the workspace never had a customer', async () => {
      const { stripe, organizations, write } = granted();
      organizations.getOrgById.mockResolvedValue({
        id: 'org',
        name: 'Acme',
        paymentId: null as unknown as string,
      });
      organizations.getTeam.mockResolvedValue({
        users: [{ user: { email: 'owner@example.test' } }],
      });
      api.customers.create.mockResolvedValue({ id: 'cus_new' });

      await stripe.buyCredits('org', PACK, '/seo', BUYER);

      expect(created().customer).toBe('cus_new');
      expect(created()).not.toHaveProperty('customer_email');
      expect(write).toHaveBeenCalledWith('org', 'cus_new');
    });
  });

  describe('refunds and disputes', () => {
    const refunded = (amount_refunded: number) =>
      event('charge.refunded', {
        payment_intent: 'pi_1',
        amount: 900,
        amount_refunded,
        // Stripe copies the payment's metadata to the charge
        metadata: session().metadata,
      });

    it('take back the unspent credits of the pack', async () => {
      const { stripe, subscriptions, purchases, extra } = setup();
      await stripe.processWebhook(completed());
      await subscriptions.chargeCredits('check', 'org', TYPE, 100, 0);

      await stripe.processWebhook(refunded(900));
      await stripe.processWebhook(refunded(900));

      expect(purchases[0]).toMatchObject({
        status: 'refunded',
        removedCredits: 400,
      });
      expect(await extra()).toBe(0);
    });

    it('take them back for a lost dispute only', async () => {
      const { stripe, extra } = setup();
      await stripe.processWebhook(completed());
      const closed = (status: string) =>
        event('charge.dispute.closed', {
          payment_intent: 'pi_1',
          status,
          metadata: {},
        });

      await stripe.processWebhook(closed('won'));
      expect(await extra()).toBe(500);
      await stripe.processWebhook(closed('lost'));
      expect(await extra()).toBe(0);
    });

    it('of a subscription payment change no credits', async () => {
      const { stripe, extra } = setup();
      await stripe.processWebhook(completed());

      await stripe.processWebhook(
        event('charge.refunded', {
          payment_intent: 'pi_subscription',
          amount: 2900,
          amount_refunded: 2900,
          metadata: {},
        })
      );

      expect(await extra()).toBe(500);
    });

    it('made before the purchase was recorded still count', async () => {
      const { stripe, extra } = setup();
      api.paymentIntents.retrieve.mockResolvedValue({
        latest_charge: { amount: 900, amount_refunded: 900 },
      });

      // the refund event came first and found nothing
      await stripe.processWebhook(refunded(900));
      await stripe.processWebhook(completed());

      expect(await extra()).toBe(0);
    });
  });

  describe('coming back from the payment', () => {
    it('adds the credits if the webhook has not yet, and once', async () => {
      const { stripe, extra } = setup();
      api.checkout.sessions.retrieve.mockResolvedValue(session());

      const both = await Promise.all([
        stripe.confirmCredits('org', 'cs_1'),
        stripe.processWebhook(completed()),
      ]);

      expect(both[0]).toEqual({ paid: true, added: true });
      expect(await extra()).toBe(500);
    });

    it('reports a paid checkout it has to refuse', async () => {
      const { stripe } = setup();
      api.checkout.sessions.retrieve.mockResolvedValue(
        session({ amount_total: 100 })
      );

      await expect(stripe.confirmCredits('org', 'cs_1')).resolves.toEqual({
        paid: true,
        added: false,
      });
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        extra: {
          stripeObjectId: 'cs_1',
          stripeEventType: 'confirm',
          organizationId: 'org',
        },
      });
    });

    it('does not show another workspace’s checkout', async () => {
      const { stripe, purchases } = setup();
      api.checkout.sessions.retrieve.mockResolvedValue(session());

      await expect(
        stripe.confirmCredits('other', 'cs_1')
      ).rejects.toMatchObject({ status: 404 });
      api.checkout.sessions.retrieve.mockResolvedValue(
        session({ metadata: null })
      );
      await expect(
        stripe.confirmCredits('org', 'cs_1')
      ).rejects.toMatchObject({ status: 404 });
      api.checkout.sessions.retrieve.mockRejectedValue(
        Object.assign(new Error('No such session'), {
          code: 'resource_missing',
        })
      );
      await expect(
        stripe.confirmCredits('org', 'cs_missing')
      ).rejects.toMatchObject({ status: 404 });
      api.checkout.sessions.retrieve.mockRejectedValue(new Error('down'));
      await expect(
        stripe.confirmCredits('org', 'cs_1')
      ).rejects.toMatchObject({ status: 503 });
      expect(purchases).toEqual([]);
    });

    it('adds nothing for a checkout that is not paid', async () => {
      const { stripe, purchases } = setup();
      api.checkout.sessions.retrieve.mockResolvedValue(
        session({ payment_status: 'unpaid' })
      );

      await expect(stripe.confirmCredits('org', 'cs_1')).resolves.toEqual({
        paid: false,
        added: false,
      });
      expect(purchases).toEqual([]);
    });
  });
});

// a payment as Stripe lists it, newest first
const charge = (over: Record<string, any> = {}) => ({
  id: 'ch_sub',
  status: 'succeeded',
  amount: 2900,
  currency: 'usd',
  created: Math.floor(Date.now() / 1000) - 3600,
  refunded: false,
  amount_refunded: 0,
  invoice: 'in_1',
  metadata: {} as Record<string, string>,
  ...over,
});

// the metadata of the payment is copied to it, and it has no invoice
const packCharge = (over: Record<string, any> = {}) =>
  charge({
    id: 'ch_pack',
    amount: 900,
    invoice: null,
    metadata: session().metadata,
    ...over,
  });

describe('what reads the customer’s payments', () => {
  const org = { id: 'org', paymentId: 'cus_1' } as any;
  const monthly = (over: Record<string, any> = {}) => ({
    id: 'sub_1',
    status: 'active',
    discounts: [] as string[],
    items: { data: [{ price: { recurring: { interval: 'month' } } }] },
    ...over,
  });
  const paid = (...charges: ReturnType<typeof charge>[]) =>
    api.charges.list.mockImplementation(
      async ({ limit }: { limit: number }) => ({
        data: charges.slice(0, limit),
      })
    );
  const subscribed = (...subscriptions: Record<string, any>[]) =>
    api.subscriptions.list.mockResolvedValue({ data: subscriptions });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_DISCOUNT_ID = 'discount';
    subscribed(monthly());
    api.invoices.retrieve.mockResolvedValue({
      parent: { subscription_details: { subscription: 'sub_1' } },
    });
  });
  afterEach(() => {
    delete process.env.STRIPE_DISCOUNT_ID;
  });

  describe('the retention discount', () => {
    it.each([
      ['is offered on a payment over $10', [charge()], monthly(), true],
      [
        'goes by the latest payment only',
        [charge({ amount: 1000 }), charge()],
        monthly(),
        false,
      ],
      ['is not offered before any payment', [], monthly(), false],
      [
        'is not offered on a yearly plan',
        [charge()],
        monthly({
          items: { data: [{ price: { recurring: { interval: 'year' } } }] },
        }),
        false,
      ],
      [
        'is not offered twice',
        [charge()],
        monthly({ discounts: ['di_1'] }),
        false,
      ],
    ])('%s', async (_, charges, subscription, offered) => {
      const { stripe } = setup();
      paid(...charges);
      subscribed(subscription);

      await expect(stripe.checkDiscount(org)).resolves.toBe(offered);
    });
  });

  describe('the retention discount after a pack', () => {
    it('stays offered to a subscriber who bought a small one', async () => {
      const { stripe } = setup();
      paid(packCharge(), charge());

      await expect(stripe.checkDiscount(org)).resolves.toBe(true);
    });

    it('is not earned by buying one while trialing', async () => {
      const { stripe } = setup();
      paid(packCharge({ amount: 2900 }));
      subscribed(monthly({ status: 'trialing' }));

      await expect(stripe.checkDiscount(org)).resolves.toBe(false);
    });
  });

  describe('the self refund', () => {
    const preview = () => {
      const { stripe, subscriptions } = setup();
      jest
        .spyOn(subscriptions, 'getSubscriptionByOrganizationId')
        .mockResolvedValue({
          subscriptionTier: 'STANDARD',
          period: 'MONTHLY',
        } as never);
      return stripe.chatbaseRefundPreview('org');
    };

    it('gives back the last subscription payment', async () => {
      paid(charge());

      await expect(preview()).resolves.toMatchObject({
        eligible: true,
        chargeId: 'ch_sub',
        amount: 29,
      });
    });

    it('is still open after a pack was refunded', async () => {
      paid(packCharge({ refunded: true, amount_refunded: 900 }), charge());

      await expect(preview()).resolves.toMatchObject({
        eligible: true,
        chargeId: 'ch_sub',
      });
    });

    it.each([
      ['the subscription', charge({ amount_refunded: 100 })],
      ['any other payment', charge({ id: 'ch_one', refunded: true })],
    ])('is given once, also after a refund of %s', async (_, refunded) => {
      paid(refunded, charge());

      await expect(preview()).resolves.toEqual({
        eligible: false,
        reason: 'A refund was already issued for this customer',
      });
    });
  });
});

describe('the Stripe client', () => {
  const was = process.env.STRIPE_API_URL;
  afterEach(() => {
    process.env.STRIPE_API_URL = was;
  });

  it.each(['nonsense', 'http://127.0.0.1:12111'])(
    'takes no address from the environment (STRIPE_API_URL=%s)',
    (url) => {
      process.env.STRIPE_API_URL = url;

      jest.isolateModules(() => {
        require('./stripe.service');
        const { default: Client } = require('stripe');
        expect(Client.mock.lastCall).toEqual([expect.any(String)]);
      });
    }
  );
});
