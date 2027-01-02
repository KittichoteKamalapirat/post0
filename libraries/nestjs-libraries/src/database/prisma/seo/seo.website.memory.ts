// Enough of Prisma, kept in memory, for the real SEO repositories' queries, so
// that what they filter by is what the specs test. CI has no Postgres
type Row = Record<string, any>;

const DATES = ['createdAt', 'updatedAt'];

const same = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date
    ? a.getTime() === b.getTime()
    : a === b;

const conditions: Record<string, (value: any, want: any) => boolean> = {
  in: (value, want) => want.includes(value),
  not: (value, want) => !same(value, want),
  gte: (value, want) => value !== null && value >= want,
  lt: (value, want) => value !== null && value < want,
  lte: (value, want) => value !== null && value <= want,
  equals: (value, want) => JSON.stringify(value) === JSON.stringify(want),
};

export const seoMemory = () => {
  const data = {
    organizations: [] as Row[],
    seoCheck: [] as Row[],
    seoAnswer: [] as Row[],
    seoLookup: [] as Row[],
    seoTracker: [] as Row[],
    seoRankTracker: [] as Row[],
    seoSiteSnapshot: [] as Row[],
    seoWebsite: [] as Row[],
    seoSiteAudit: [] as Row[],
    seoPlanDone: [] as Row[],
    seoStrengthSite: [] as Row[],
    seoStrengthReading: [] as Row[],
    credits: [] as Row[],
  };
  type Model = keyof typeof data;

  const defaults: Partial<Record<Model, Row>> = {
    seoCheck: { status: 'running', trackerId: null, reportDue: false },
    seoLookup: {
      status: 'running',
      cost: 0,
      result: null,
      error: null,
      delivered: 0,
      ranked: 0,
      trackerId: null,
      reportDue: false,
    },
    seoSiteSnapshot: { searches: null, searchesAt: null },
    seoWebsite: { nextRunAt: null, skippedReason: null },
    seoStrengthSite: { checkedAt: null },
  };

  const relations: Partial<
    Record<Model, Record<string, [Model, (row: Row, other: Row) => boolean]>>
  > = {
    organizations: {
      seoTrackers: ['seoTracker', (p, o) => o.organizationId === p.id],
      seoRankTrackers: ['seoRankTracker', (p, o) => o.organizationId === p.id],
    },
    seoWebsite: {
      organization: ['organizations', (p, o) => o.id === p.organizationId],
    },
    seoStrengthSite: {
      organization: ['organizations', (p, o) => o.id === p.organizationId],
    },
    seoTracker: {
      organization: ['organizations', (p, o) => o.id === p.organizationId],
      checks: ['seoCheck', (p, o) => o.trackerId === p.id],
    },
    seoLookup: {
      organization: ['organizations', (p, o) => o.id === p.organizationId],
      tracker: ['seoRankTracker', (p, o) => o.id === p.trackerId],
    },
    seoRankTracker: {
      organization: ['organizations', (p, o) => o.id === p.organizationId],
      lookups: ['seoLookup', (p, o) => o.trackerId === p.id],
    },
    seoCheck: {
      organization: ['organizations', (p, o) => o.id === p.organizationId],
      tracker: ['seoTracker', (p, o) => o.id === p.trackerId],
      answers: ['seoAnswer', (p, o) => o.checkId === p.id],
    },
  };
  const TO_ONE = ['organization', 'tracker'];

  const related = (model: Model, key: string, row: Row) => {
    const [other, joins] = relations[model]![key];
    return [other, data[other].filter((o) => joins(row, o))] as const;
  };

  const matches = (model: Model, row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([key, want]) => {
      if (want === undefined) return true;
      if (key === 'OR') {
        return (want as Row[]).some((one) => matches(model, row, one));
      }
      if (relations[model]?.[key]) {
        const [other, rows] = related(model, key, row);
        return TO_ONE.includes(key)
          ? rows.some((o) => matches(other, o, want))
          : rows.some((o) => matches(other, o, want.some));
      }
      if (want && typeof want === 'object' && !(want instanceof Date)) {
        return Object.entries(want).every(([how, value]) => {
          if (!conditions[how]) {
            throw new Error(
              `The fake database has no filter for ${key}.${how}`
            );
          }
          return conditions[how](row[key], value);
        });
      }
      return same(row[key], want);
    });

  const shape = (model: Model, row: Row, select?: Row): Row =>
    select
      ? Object.fromEntries(
          Object.entries(select).map(([key, how]) => {
            if (!relations[model]?.[key]) return [key, row[key]];
            const [other, rows] = related(model, key, row);
            const found = query(other, rows, how);
            return [key, TO_ONE.includes(key) ? found[0] : found];
          })
        )
      : { ...row };

  const query = (
    model: Model,
    rows: Row[],
    { where, orderBy, take = Infinity, select }: Row = {}
  ) => {
    const found = rows.filter((row) => matches(model, row, where));
    for (const order of [orderBy || []].flat().reverse()) {
      const [[key, way]] = Object.entries(order);
      found.sort(
        (a, b) => ((a[key] as any) - (b[key] as any)) * (way === 'asc' ? 1 : -1)
      );
    }
    return found.slice(0, take).map((row) => shape(model, row, select));
  };

  let made = 0;
  // each row is made a millisecond after the one before, so that order holds
  const stamp = () => new Date(Date.now() + ++made);

  const change = (row: Row, values: Row) => {
    Object.assign(row, values);
    row.updatedAt = values.updatedAt ?? new Date();
  };

  const table = (model: Model) => {
    const rows = data[model];
    const add = (values: Row) => {
      const at = stamp();
      const row: Row = {
        id: `${model}-${made}`,
        ...Object.fromEntries(DATES.map((key) => [key, at])),
        ...defaults[model],
        ...values,
      };
      rows.push(row);
      return row;
    };
    // a compound unique key arrives as one object under the joined name
    const unique = (where: Row) =>
      Object.entries(where).reduce<Row>(
        (all, [key, value]) =>
          key.includes('_') ? { ...all, ...value } : { ...all, [key]: value },
        {}
      );

    return {
      findMany: async (how: Row) => query(model, rows, how),
      findFirst: async (how: Row) => query(model, rows, how)[0] ?? null,
      findUnique: async (how: Row) => query(model, rows, how)[0] ?? null,
      create: async ({ data: values, select }: Row) =>
        shape(model, add(values), select),
      updateMany: async ({ where, data: values }: Row) => {
        const found = rows.filter((row) => matches(model, row, where));
        found.forEach((row) => change(row, values));
        return { count: found.length };
      },
      upsert: async ({ where, create, update }: Row) => {
        const row = rows.find((p) => matches(model, p, unique(where)));
        if (row) {
          change(row, update);
          return { ...row };
        }
        return { ...add(create) };
      },
      deleteMany: async ({ where }: Row) => {
        let count = 0;
        for (let index = rows.length - 1; index >= 0; index--) {
          if (matches(model, rows[index], where)) {
            rows.splice(index, 1);
            count++;
          }
        }
        return { count };
      },
    };
  };

  const models = Object.fromEntries(
    (Object.keys(data) as Model[]).map((model) => [model, table(model)])
  ) as Record<Model, ReturnType<typeof table>>;

  return {
    data,
    models,
    transaction: {
      model: {
        $transaction: (run: (tx: typeof models) => unknown) => run(models),
      },
    },
    workspace: (id: string) => {
      data.organizations.push({ id, deletedAt: null });
    },
  };
};
