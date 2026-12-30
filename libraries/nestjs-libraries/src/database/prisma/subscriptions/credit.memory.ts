import { isUndefined, omitBy } from 'lodash';
import { SubscriptionRepository } from './subscription.repository';
import { SubscriptionService } from './subscription.service';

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
    create: async ({ data }: Row) => {
      const row = { ...defaults(), ...data };
      rows.push(row);
      return { ...row };
    },
    delete: async ({ where }: Row) => {
      rows.splice(rows.findIndex((row) => matches(row, where)), 1);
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
export const ledger = (post0Access = {} as any) => {
  const credits: Row[] = [];
  const purchases: Row[] = [];
  let next = 0;
  const creditModel = {
    credits: table(credits, ['id'], () => ({
      id: `credit-${++next}`,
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
    service: new SubscriptionService(repository, {} as any, {} as any, post0Access),
  };
};
