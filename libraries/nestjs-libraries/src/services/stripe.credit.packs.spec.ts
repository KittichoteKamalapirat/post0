import dayjs from 'dayjs';
import { StripeService } from './stripe.service';
import { ledger } from '@post0/nestjs-libraries/database/prisma/subscriptions/credit.memory';

// the Stripe API, only what these paths call
jest.mock('stripe', () => {
  const api = {
    checkout: { sessions: { create: jest.fn(), retrieve: jest.fn() } },
    paymentIntents: { retrieve: jest.fn() },
    customers: { create: jest.fn() },
    subscriptions: { list: jest.fn() },
  };
  return {
    __esModule: true,
    default: function () {
      return api;
    },
    api,
  };
});
const { api } = jest.requireMock('stripe');

const TYPE = 'seo_credits';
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

    await expect(stripe.buyCredits('org', PACK, '/seo')).resolves.toEqual({
      url: 'https://pay.test/cs_1',
    });

    const metadata = {
      service: 'post0',
      kind: 'credit_pack',
      organizationId: 'org',
      creditType: TYPE,
      packId: 'seo_small',
      credits: '500',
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

  it('gives the credits of our own list, not the ones the session names', async () => {
    const { stripe, extra } = setup();
    const { metadata } = session();

    await stripe.processWebhook(
      completed(session({ metadata: { ...metadata, credits: '999999' } }))
    );

    expect(await extra()).toBe(500);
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
    ['a pack we do not sell', meta({ packId: 'seo_huge' })],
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
    jest
      .spyOn(subscriptions, 'addCreditPurchase')
      .mockRejectedValueOnce(new Error('database down'));
    jest
      .spyOn(subscriptions, 'refundCreditPurchase')
      .mockRejectedValueOnce(new Error('database down'));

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
