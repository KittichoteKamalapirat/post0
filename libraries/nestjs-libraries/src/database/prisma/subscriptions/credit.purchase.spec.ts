import dayjs from 'dayjs';
import { ledger } from './credit.memory';

const TYPE = 'seo_credits';
const monthStart = () => dayjs().startOf('month');

const bought = (org: string, session: string, extra: Record<string, unknown> = {}) => ({
  organizationId: org,
  type: TYPE,
  packId: 'seo_small',
  credits: 500,
  amount: 900,
  currency: 'usd',
  stripeSessionId: session,
  stripePaymentIntentId: `pi_${session}`,
  ...extra,
});

describe('bought credits', () => {
  it('are nothing before anything is bought', async () => {
    const { service } = ledger();
    await service.chargeCredits('check', 'org', TYPE, 4);

    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 0, covered: 0 });
  });

  it('pay only the part of a charge the allowance does not', async () => {
    const { service, credits } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));
    await service.chargeCredits('allowance', 'org', TYPE, 10);
    await service.chargeCredits('split', 'org', TYPE, 10, 4);

    expect(credits.map((p) => p.allowanceCredits)).toEqual([null, 4]);
    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 494, covered: 6 });
    await expect(
      service.usedCredits('org', monthStart(), TYPE)
    ).resolves.toBe(20);
  });

  it('do not come back when the month rolls over', async () => {
    const { service, credits } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));
    await service.chargeCredits('old', 'org', TYPE, 30, 0);
    credits[0].createdAt = dayjs().subtract(2, 'month').toDate();

    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 470, covered: 0 });
  });

  it('come back before the allowance when less is delivered than charged', async () => {
    const { service, credits } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));
    await service.chargeCredits('split', 'org', TYPE, 10, 4);
    // what closing a check or a lookup does to its charge
    credits[0].credits = 7;

    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 497, covered: 3 });

    await service.refundCredits('org', 'split');
    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 500, covered: 0 });
  });

  it('are added once for one checkout, also when asked twice at once', async () => {
    const { service, purchases } = ledger();

    const added = await Promise.all([
      service.addCreditPurchase(bought('org', 'one')),
      service.addCreditPurchase(bought('org', 'one')),
    ]);
    const again = await service.addCreditPurchase(bought('org', 'one'));

    expect(added.sort()).toEqual([false, true]);
    expect(again).toBe(false);
    expect(purchases).toHaveLength(1);
  });

  it('are kept apart between workspaces and types of credit', async () => {
    const { service } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));
    await service.addCreditPurchase(
      bought('org', 'two', { type: 'create_credits' })
    );

    await expect(
      service.extraCredits('other', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 0, covered: 0 });
    await expect(service.getCreditPurchases('other', TYPE)).resolves.toEqual(
      []
    );
    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 500, covered: 0 });
  });

  it('are listed newest first, without the payment ids', async () => {
    const { service } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));
    await service.addCreditPurchase(bought('org', 'two', { credits: 2000 }));

    const list = await service.getCreditPurchases('org', TYPE);

    expect(list.map((p) => p.credits)).toEqual([2000, 500]);
    expect(Object.keys(list[0]).sort()).toEqual([
      'amount',
      'createdAt',
      'credits',
      'currency',
      'id',
      'removedCredits',
      'status',
    ]);
  });
});

describe('a refund of bought credits', () => {
  it('takes back what is left unspent of that purchase, never more', async () => {
    const { service, purchases } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));
    await service.addCreditPurchase(bought('org', 'two'));
    // the older purchase is spent first: all of it and 100 of the next
    await service.chargeCredits('spent', 'org', TYPE, 600, 0);

    await service.refundCreditPurchase('pi_one', 900, 900);
    await service.refundCreditPurchase('pi_two', 900, 900);

    expect(purchases.map((p) => [p.status, p.removedCredits])).toEqual([
      ['refunded', 0],
      ['refunded', 400],
    ]);
    await expect(
      service.extraCredits('org', monthStart(), TYPE)
    ).resolves.toEqual({ extra: 0, covered: 600 });
  });

  it('takes the same share of the credits as of the money', async () => {
    const { service, purchases } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));

    await service.refundCreditPurchase('pi_one', 450, 900);

    expect(purchases[0]).toMatchObject({
      status: 'partly_refunded',
      refundedAmount: 450,
      removedCredits: 250,
    });
  });

  it('counts a repeated or older event once', async () => {
    const { service, purchases } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));

    await Promise.all([
      service.refundCreditPurchase('pi_one', 450, 900),
      service.refundCreditPurchase('pi_one', 450, 900),
    ]);
    await service.refundCreditPurchase('pi_one', 180, 900);
    expect(purchases[0].removedCredits).toBe(250);

    await service.refundCreditPurchase('pi_one', 900, 900);
    expect(purchases[0]).toMatchObject({
      status: 'refunded',
      removedCredits: 500,
    });
  });

  it('of a payment that bought no credits changes nothing', async () => {
    const { service, purchases } = ledger();
    await service.addCreditPurchase(bought('org', 'one'));

    await service.refundCreditPurchase('pi_subscription', 900, 900);
    await service.refundCreditPurchase('', 900, 900);
    await service.refundCreditPurchase('pi_one', 0, 900);
    await service.refundCreditPurchase('pi_one', 900, 0);

    expect(purchases[0]).toMatchObject({
      status: 'paid',
      refundedAmount: 0,
      removedCredits: 0,
    });
  });
});
