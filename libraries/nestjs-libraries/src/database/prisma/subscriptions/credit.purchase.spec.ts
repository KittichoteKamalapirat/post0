import dayjs from 'dayjs';
import { isUndefined, omitBy } from 'lodash';
import { SubscriptionRepository } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.repository';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';

type Row = Record<string, any>;

const matches = (row: Row, where: Row = {}): boolean =>
  Object.entries(where).every(([key, want]) => {
    if (want && typeof want === 'object') {
      if ('gte' in want) return row[key] >= want.gte;
      if ('not' in want) return (row[key] ?? null) !== want.not;
      throw new Error(`The fake database has no filter for ${key}`);
    }
    return row[key] === want;
  });

const pick = (row: Row, select?: Row) =>
  select
    ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]]))
    : { ...row };

// rows kept in memory, unique on the columns named
const table = (rows: Row[], unique: string[], defaults: () => Row) => {
  const findMany = async ({ where, orderBy, take = Infinity, select }: Row) => {
    const found = rows.filter((row) => matches(row, where));
    if (orderBy) {
      const [[key, way]] = Object.entries(orderBy);
      found.sort((a, b) => (a[key] - b[key]) * (way === 'asc' ? 1 : -1));
    }
    return found.slice(0, take).map((row) => pick(row, select));
  };
  const taken = (one: Row) =>
    rows.some((row) => unique.some((key) => row[key] === one[key]));

  return {
    findMany,
    findFirst: async (query: Row) => (await findMany(query))[0] ?? null,
    groupBy: async ({ where }: Row) => {
      const found = rows.filter((row) => matches(row, where));
      return found.length
        ? [{ _sum: { credits: found.reduce((n, row) => n + row.credits, 0) } }]
        : [];
    },
    upsert: async ({ where, create, select }: Row) => {
      let row = rows.find((p) => matches(p, where));
      if (!row) {
        // Prisma leaves an undefined value out
        row = { ...defaults(), ...omitBy(create, isUndefined) };
        rows.push(row);
      }
      return pick(row, select);
    },
    createMany: async ({ data, skipDuplicates }: Row) => {
      let count = 0;
      for (const one of data as Row[]) {
        const row = { ...defaults(), ...one };
        if (taken(row)) {
          if (!skipDuplicates) throw new Error('Unique constraint failed');
          continue;
        }
        rows.push(row);
        count++;
      }
      return { count };
    },
    updateMany: async ({ where, data }: Row) => {
      const found = rows.filter((row) => matches(row, where));
      for (const row of found) Object.assign(row, data);
      return { count: found.length };
    },
    deleteMany: async ({ where }: Row) => {
      let count = 0;
      for (let index = rows.length - 1; index >= 0; index--) {
        if (matches(rows[index], where)) {
          rows.splice(index, 1);
          count++;
        }
      }
      return { count };
    },
  };
};

// the real repository and service over rows kept in memory
const ledger = () => {
  const credits: Row[] = [];
  const purchases: Row[] = [];
  let next = 0;
  const creditModel = {
    credits: table(credits, ['id'], () => ({
      createdAt: new Date(),
      allowanceCredits: null,
    })),
  };
  const purchaseModel = {
    creditPurchase: table(purchases, ['id', 'stripeSessionId'], () => ({
      id: `purchase-${++next}`,
      createdAt: new Date(Date.now() + next),
      status: 'paid',
      refundedAmount: 0,
      removedCredits: 0,
    })),
  };
  const repository = new SubscriptionRepository(
    {} as any,
    {} as any,
    {} as any,
    { model: creditModel } as any,
    {} as any,
    { model: purchaseModel } as any
  );

  return {
    credits,
    purchases,
    service: new SubscriptionService(repository, {} as any, {} as any),
  };
};

const TYPE = 'seo_credits';
const monthStart = () => dayjs().startOf('month');

const bought = (org: string, session: string, extra: Partial<Row> = {}) => ({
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
      status: 'paid',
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
