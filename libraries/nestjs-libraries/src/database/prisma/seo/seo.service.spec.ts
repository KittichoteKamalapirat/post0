import dayjs from 'dayjs';
import {
  AiAnswer,
  DataforseoError,
  DataforseoService,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { StartSeoCheckDto } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoService } from './seo.service';

const mockCounts = new Map<string, number>();
const mockLocks = new Map<string, number>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async (key: string) => {
      mockCounts.set(key, (mockCounts.get(key) || 0) + 1);
      return mockCounts.get(key);
    },
    expire: async (key: string, seconds: number) => {
      if (mockLocks.has(key)) {
        mockLocks.set(key, Date.now() + seconds * 1000);
      }
      return 1;
    },
    set: async (key: string, _: string, __: 'EX', seconds: number) => {
      if ((mockLocks.get(key) || 0) > Date.now()) {
        return null;
      }
      mockLocks.set(key, Date.now() + seconds * 1000);
      return 'OK';
    },
    del: async (key: string) => mockLocks.delete(key),
  },
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service',
  () => ({ SubscriptionService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);

const body: StartSeoCheckDto = {
  brand: 'Acme',
  domain: 'acme.com',
  competitors: [{ name: 'Rival', domain: 'rival.io' }],
  questions: ['Which tool schedules posts?', 'What is the cheapest scheduler?'],
  engines: ['chatgpt', 'google_ai_overview'],
};

const status = (code: number) => ({ status: code });

const answered = (answer: string, ...domains: string[]): AiAnswer => ({
  state: 'answered',
  answer,
  citations: domains.map((domain, index) => ({
    url: `https://${domain}/`,
    domain,
    title: null,
    position: index + 1,
  })),
});
const nothing = (state: 'no_answer' | 'failed'): AiAnswer => ({
  state,
  answer: null,
  citations: [],
});

const setup = ({
  pro = true,
  configured = true,
  provider: client = undefined as DataforseoService | undefined,
} = {}) => {
  const checks: any[] = [];
  const answers: any[] = [];
  let charges: { id: string; org: string; at: Date; credits: number }[] = [];
  // bought credits still unspent, as the ledger counts them
  let bought = 0;

  const owns = (org: string, checkId: string) =>
    checks.some((c) => c.id === checkId && c.organizationId === org);
  const answersOf = (checkId: string) =>
    answers.filter((a) => a.checkId === checkId).map((a) => ({ ...a }));

  const submit = jest.fn(async (_: string, __: string, tag: string) => ({
    taskId: `task-${tag}`,
    cost: 0.002,
  }));
  const read = jest.fn(
    async (_engine: string, _taskId: string): Promise<AiAnswer> => ({
      state: 'pending',
    })
  );
  const suggest = jest.fn();
  const recommend = jest.fn(
    async (_answer: string, _known: string[]): Promise<string[]> => []
  );
  const toDo = jest.fn(async (_input: any): Promise<any[]> => []);
  const charge = jest.fn(
    async (id: string, org: string, _type: string, credits: number) => {
      charges.push({ id, org, at: new Date(), credits });
    }
  );
  const save = jest.fn(async (org: string, id: string, data: any) => {
    const answer = answers.find(
      (a) => a.id === id && a.status === 'pending' && owns(org, a.checkId)
    );
    if (answer) {
      Object.assign(answer, data);
    }
    return { count: answer ? 1 : 0 };
  });
  const saveOthers = jest.fn(
    async (org: string, id: string, others: string) => {
      const answer = answers.find(
        (a) =>
          a.id === id &&
          a.status === 'answered' &&
          a.others === null &&
          owns(org, a.checkId)
      );
      if (answer) {
        answer.others = others;
      }
      return { count: answer ? 1 : 0 };
    }
  );
  const end = jest.fn(async (org: string, id: string, data: any) => {
    const check = checks.find(
      (c) => c.id === id && c.status === 'running' && owns(org, id)
    );
    if (!check) {
      return;
    }
    Object.assign(check, data);
    charges = charges.flatMap((c) =>
      c.id !== id ? [c] : data.credits ? [{ ...c, credits: data.credits }] : []
    );
  });

  const service = new SeoService(
    {
      createCheck: async (organizationId: string, data: any, rows: any[]) => {
        const check = {
          id: `check-${checks.length + 1}`,
          organizationId,
          status: 'running',
          error: null,
          createdAt: new Date(),
          todos: null,
          todoTries: 0,
          ...data,
        };
        checks.push(check);
        const created = rows.map((row, index) => ({
          id: `answer-${answers.length + index + 1}`,
          checkId: check.id,
          status: 'pending',
          taskId: null,
          cost: 0,
          answer: null,
          citations: null,
          brands: null,
          others: null,
          createdAt: new Date(),
          ...row,
        }));
        answers.push(...created);
        return { id: check.id, answers: created.map((a) => ({ ...a })) };
      },
      getChecks: async (org: string) =>
        checks
          .filter((c) => c.organizationId === org)
          .map((c) => ({ ...c, answers: answersOf(c.id) }))
          .reverse(),
      getCheck: async (org: string, id: string) =>
        owns(org, id)
          ? { ...checks.find((c) => c.id === id), answers: answersOf(id) }
          : null,
      getRunningChecks: async (org: string) =>
        checks
          .filter((c) => c.organizationId === org && c.status === 'running')
          .map((c) => ({ ...c })),
      getPendingAnswers: async (org: string, checkId: string) =>
        owns(org, checkId)
          ? answersOf(checkId).filter((a) => a.status === 'pending')
          : [],
      getAnswerStatuses: async (org: string, checkId: string) =>
        owns(org, checkId) ? answersOf(checkId) : [],
      updatePendingAnswer: save,
      saveOtherBrands: saveOthers,
      endCheck: end,
      getTodoState: async (org: string, id: string) =>
        owns(org, id) ? { ...checks.find((c) => c.id === id) } : null,
      claimTodoTry: async (org: string, id: string, max: number) => {
        const check = checks.find(
          (c) =>
            c.id === id &&
            owns(org, id) &&
            c.status === 'done' &&
            c.todos === null &&
            c.todoTries < max
        );
        if (check) {
          check.todoTries++;
        }
        return { count: check ? 1 : 0 };
      },
      saveTodos: async (org: string, id: string, todos: string) => {
        const check = checks.find(
          (c) => c.id === id && owns(org, id) && c.todos === null
        );
        if (check) {
          check.todos = todos;
        }
        return { count: check ? 1 : 0 };
      },
      getRunningLookups: async (): Promise<[]> => [],
      getTracker: async (): Promise<null> => null,
    } as any,
    client ||
      ({
        enabled: () => configured,
        submitAiAnswer: submit,
        readAiAnswer: read,
      } as any),
    {
      usedCredits: async (org: string, from: dayjs.Dayjs) =>
        charges
          .filter((c) => c.org === org && !from.isAfter(c.at))
          .reduce((all, c) => all + c.credits, 0),
      chargeCredits: charge,
      extraCredits: async () => ({ extra: bought, covered: 0 }),
    } as any,
    { enabled: () => true, hasActivePro: async () => pro } as any,
    {
      suggestSeoQuestions: suggest,
      listRecommendedBrands: recommend,
      suggestSeoTodos: toDo,
    } as any
  );

  const left = async (org = 'org') =>
    (await service.getChecks(org)).credits.left;
  const spend = (credits: number, at = new Date()) =>
    charges.push({ id: `spent-${charges.length}`, org: 'org', at, credits });
  const later = () => {
    for (const key of mockLocks.keys()) {
      if (key.startsWith('seoCollect:')) {
        mockLocks.delete(key);
      }
    }
  };
  const age = (minutes: number) => {
    for (const row of [...checks, ...answers]) {
      row.createdAt = dayjs(row.createdAt).subtract(minutes, 'minute').toDate();
    }
  };
  const open = async (id: string) => {
    later();
    return service.getCheck('org', id);
  };
  const provider = (by: (engine: string, question: string) => AiAnswer) =>
    read.mockImplementation(async (engine: string, taskId: string) => {
      const answer = answers.find((a) => a.taskId === taskId);
      return by(engine, answer.question);
    });

  return {
    service,
    checks,
    answers,
    submit,
    read,
    suggest,
    charge,
    left,
    spend,
    buy: (credits: number) => {
      bought = credits;
    },
    later,
    age,
    open,
    provider,
    save,
    end,
    recommend,
    saveOthers,
    toDo,
  };
};

describe('SeoService', () => {
  beforeEach(() => {
    mockCounts.clear();
    mockLocks.clear();
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.DATAFORSEO_LOGIN = 'me@example.com';
    process.env.DATAFORSEO_PASSWORD = 'secret';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    delete process.env.POST0_SEO_ENABLED;
    delete process.env.DATAFORSEO_LOGIN;
    delete process.env.DATAFORSEO_PASSWORD;
    jest.restoreAllMocks();
  });

  it('does not exist while the switch is off', async () => {
    delete process.env.POST0_SEO_ENABLED;
    const { service, submit, suggest, charge } = setup();

    await expect(service.getChecks('org')).rejects.toMatchObject(status(404));
    await expect(service.getCheck('org', 'x')).rejects.toMatchObject(
      status(404)
    );
    await expect(service.startCheck('org', body)).rejects.toMatchObject(
      status(404)
    );
    await expect(
      service.suggestQuestions('org', {
        brand: 'Acme',
        domain: 'acme.com',
        description: 'Schedules posts',
      })
    ).rejects.toMatchObject(status(404));
    expect(submit).not.toHaveBeenCalled();
    expect(suggest).not.toHaveBeenCalled();
    expect(charge).not.toHaveBeenCalled();
  });

  it('lists but cannot start without a provider', async () => {
    const { service, charge } = setup({ configured: false });

    await expect(service.startCheck('org', body)).rejects.toMatchObject(
      status(503)
    );

    expect(charge).not.toHaveBeenCalled();
    expect(await service.getChecks('org')).toMatchObject({
      checks: [],
      cost: { answer: 1 },
      engines: [
        { id: 'chatgpt', label: 'ChatGPT' },
        { id: 'gemini', label: 'Gemini' },
        { id: 'google_ai_overview', label: 'Google AI Overviews' },
      ],
    });
  });

  describe('bought credits', () => {
    afterEach(() => {
      delete process.env.POST0_SEO_PACKS_ENABLED;
    });

    it('are part of what is left, and can be bought only while the switch is on', async () => {
      const { service, buy, spend } = setup();
      const plain = { left: 300, limit: 300, monthly: true };
      await expect(service.credits('org')).resolves.toEqual(plain);

      buy(500);
      spend(290);
      const withExtra = { left: 510, limit: 300, monthly: true, extra: 500 };
      await expect(service.credits('org')).resolves.toEqual(withExtra);
      expect((await service.getChecks('org')).credits).toEqual(withExtra);

      process.env.POST0_SEO_PACKS_ENABLED = 'true';
      await expect(service.credits('org')).resolves.toEqual({
        ...withExtra,
        canBuy: true,
      });
      // the packs switch alone turns nothing on
      delete process.env.POST0_SEO_ENABLED;
      await expect(service.credits('org')).resolves.toEqual(withExtra);
    });

    it('pay what the allowance cannot, and the charge says how much it paid', async () => {
      const { service, charge, buy, spend } = setup();
      buy(500);
      spend(297);

      const { id } = (await service.startCheck('org', body))!;

      expect(charge).toHaveBeenCalledWith(id, 'org', 'seo_credits', 4, 3);
    });

    it('start a check when the whole allowance is used up', async () => {
      const { service, charge, buy, spend } = setup();
      buy(4);
      spend(300);

      const { id } = (await service.startCheck('org', body))!;

      expect(charge).toHaveBeenCalledWith(id, 'org', 'seo_credits', 4, 0);
    });

    it('are offered in the refusal only while they can be bought', async () => {
      const { service, charge, spend } = setup();
      spend(300);

      await expect(service.startCheck('org', body)).rejects.toMatchObject({
        status: 409,
        message: 'Not enough credits for this check',
      });
      process.env.POST0_SEO_PACKS_ENABLED = 'true';
      await expect(service.startCheck('org', body)).rejects.toMatchObject({
        status: 409,
        message:
          'Not enough credits for this check. Extra credits can be bought on the SEO page.',
      });
      expect(charge).not.toHaveBeenCalled();
    });
  });

  describe('starting', () => {
    it('charges one credit a question and assistant, then asks each', async () => {
      const { service, submit, charge, left } = setup();
      let chargedFirst = false;
      submit.mockImplementation(async (_, __, tag) => {
        chargedFirst = charge.mock.calls.length === 1;
        return { taskId: `task-${tag}`, cost: 0.002 };
      });
      expect(await left()).toBe(300);

      const { id } = await service.startCheck('org', body);

      expect(chargedFirst).toBe(true);
      expect(charge).toHaveBeenCalledWith(id, 'org', 'seo_credits', 4);
      expect(await left()).toBe(296);
      expect(submit.mock.calls.map(([engine, question]) => [engine, question]))
        .toEqual([
          ['chatgpt', body.questions[0]],
          ['google_ai_overview', body.questions[0]],
          ['chatgpt', body.questions[1]],
          ['google_ai_overview', body.questions[1]],
        ]);
      expect((await service.getChecks('org')).checks).toEqual([
        expect.objectContaining({
          id,
          status: 'running',
          credits: 4,
          answers: 4,
          named: 0,
          answered: 0,
        }),
      ]);
    });

    it('keeps only the name and domain of a rival', async () => {
      const { service, open } = setup();

      const { id } = await service.startCheck('org', {
        ...body,
        competitors: [{ name: 'Rival', extra: 'x'.repeat(100) } as any],
      });

      expect((await open(id)).competitors).toEqual([{ name: 'Rival' }]);
    });

    it('gives Pro a new amount every month and a free workspace only one', async () => {
      const lastMonth = dayjs().subtract(1, 'month').toDate();
      const pro = setup();
      pro.spend(300, lastMonth);
      const free = setup({ pro: false });
      free.spend(30, lastMonth);

      expect(await pro.left()).toBe(300);
      expect(await free.left()).toBe(0);
      await expect(
        free.service.startCheck('org', body)
      ).rejects.toMatchObject(status(409));
      expect(free.submit).not.toHaveBeenCalled();
    });

    it('runs with exactly enough credits and refuses with one less', async () => {
      const enough = setup();
      enough.spend(296);
      await enough.service.startCheck('org', body);
      expect(await enough.left()).toBe(0);

      mockLocks.clear();
      const short = setup();
      short.spend(297);
      await expect(
        short.service.startCheck('org', body)
      ).rejects.toMatchObject(status(409));
      expect(short.submit).not.toHaveBeenCalled();
      expect(short.checks).toEqual([]);
    });

    it('charges once when the button is pressed twice', async () => {
      const { service, left } = setup();

      const results = await Promise.allSettled([
        service.startCheck('org', body),
        service.startCheck('org', body),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(await left()).toBe(296);
    });

    it('allows one running check for each workspace', async () => {
      const { service, later } = setup();
      await service.startCheck('org', body);
      later();

      await expect(service.startCheck('org', body)).rejects.toMatchObject(
        status(429)
      );
      await service.startCheck('other', body);
    });

    it('is not blocked by a finished check that nobody opened', async () => {
      const { service, provider, checks } = setup();
      await service.startCheck('org', body);
      provider(() => answered('Acme.'));

      await service.startCheck('org', body);

      expect(checks.map((c) => c.status)).toEqual(['done', 'running']);
    });

    it('stops after 20 checks a day for one workspace', async () => {
      const { service, provider, later } = setup();
      provider(() => answered('Acme.'));
      for (let i = 0; i < 20; i++) {
        later();
        await service.startCheck('org', body);
      }
      later();

      await expect(service.startCheck('org', body)).rejects.toMatchObject(
        status(429)
      );
      await service.startCheck('other', body);
    });

    it('asks nothing and fails the check when it cannot be charged', async () => {
      const { service, charge, submit, checks } = setup();
      charge.mockRejectedValue(new Error('database down'));

      await expect(service.startCheck('org', body)).rejects.toMatchObject(
        status(503)
      );

      expect(submit).not.toHaveBeenCalled();
      expect(checks.map((c) => c.status)).toEqual(['failed']);
    });

    it('goes on when some questions are refused', async () => {
      const { service, submit, provider, open, left } = setup();
      submit.mockRejectedValueOnce(
        new DataforseoError('refused', 40501, 0.002)
      );

      const { id } = await service.startCheck('org', body);
      provider(() => answered('Nobody.'));
      const check = await open(id);

      expect(check.status).toBe('done');
      expect(check.answers.map((a) => a.status)).toEqual([
        'failed',
        'answered',
        'answered',
        'answered',
      ]);
      expect(await left()).toBe(297);
    });

    it('gives the credits back at once when every question is refused', async () => {
      const { service, submit, left, open } = setup();
      submit.mockRejectedValue(new DataforseoError('no money', 40200));

      const { id } = await service.startCheck('org', body);

      expect(await left()).toBe(300);
      expect(await open(id)).toMatchObject({
        status: 'failed',
        error: expect.stringContaining('credits were given back'),
      });
    });
  });

  describe('collecting', () => {
    it('stays running while the provider is working', async () => {
      const { service, open } = setup();
      const { id } = await service.startCheck('org', body);

      const check = await open(id);

      expect(check.status).toBe('running');
      expect(check.answers.every((a) => a.status === 'pending')).toBe(true);
    });

    it('records what each assistant said and who it named', async () => {
      const { service, provider, open } = setup();
      const { id } = await service.startCheck('org', body);
      const [first, second] = body.questions;
      provider((engine, question) => {
        if (engine === 'chatgpt' && question === first) {
          return answered('Try Acme or Rival.', 'reviews.com', 'rival.io');
        }
        if (engine === 'chatgpt' && question === second) {
          return answered(
            'Rival is cheap.',
            'docs.acme.com',
            'reviews.com',
            'reviews.com'
          );
        }
        if (question === first) {
          return nothing('no_answer');
        }
        return answered('Only Other here.', 'other.net');
      });

      const check = await open(id);

      expect(check.status).toBe('done');
      expect(check.answers.map((a) => [a.engine, a.status])).toEqual([
        ['chatgpt', 'answered'],
        ['google_ai_overview', 'no_answer'],
        ['chatgpt', 'answered'],
        ['google_ai_overview', 'answered'],
      ]);
      expect(check.answers[0]).toMatchObject({
        answer: 'Try Acme or Rival.',
        brands: [
          { name: 'Acme', own: true, mentioned: true, cited: false },
          { name: 'Rival', own: false, mentioned: true, cited: true },
        ],
      });
      expect(check.summary).toEqual({
        overall: { answered: 3, named: 1, cited: 1 },
        engines: [
          { engine: 'chatgpt', answered: 2, named: 1, cited: 1 },
          { engine: 'google_ai_overview', answered: 1, named: 0, cited: 0 },
        ],
      });
      expect((await service.getChecks('org')).checks[0]).toMatchObject({
        status: 'done',
        answers: 4,
        answered: 3,
        named: 1,
      });
    });

    it('sums up what a check found', async () => {
      const { service, provider, open, recommend } = setup();
      const { id } = await service.startCheck('org', body);
      const [first] = body.questions;
      provider((engine, question) => {
        if (engine !== 'chatgpt') {
          return nothing('no_answer');
        }
        return question === first
          ? answered('Try Acme.', 'docs.acme.com')
          : answered('Rival or Buffer.', 'reddit.com');
      });
      recommend.mockImplementation(async (answer) =>
        answer.includes('Buffer') ? ['Buffer'] : []
      );

      const check = await open(id);

      expect(check.insights).toEqual({
        score: { percent: 50, mentioned: 1, answered: 2 },
        brands: [
          { name: 'Acme', kind: 'own', count: 1 },
          { name: 'Rival', kind: 'listed', count: 1 },
          { name: 'Buffer', kind: 'other', count: 1 },
        ],
        sources: [
          {
            domain: 'docs.acme.com',
            kind: 'own',
            count: 1,
            url: 'https://docs.acme.com/',
            title: null,
          },
          {
            domain: 'reddit.com',
            kind: 'community',
            count: 1,
            url: 'https://reddit.com/',
            title: null,
          },
        ],
        gaps: [{ question: body.questions[1], brands: ['Rival', 'Buffer'] }],
      });
      expect(check.answers[0]).not.toHaveProperty('others');
      // the row says "named in 1 of 2", a score beside it would say it twice
      expect((await service.getChecks('org')).checks[0]).not.toHaveProperty(
        'score'
      );
    });

    it('shows no other brands for what was stored before', async () => {
      const { service, provider, open, answers } = setup();
      const { id } = await service.startCheck('org', body);
      provider(() => answered('Acme.'));
      await open(id);
      for (const answer of answers) {
        answer.others = null;
      }

      expect((await open(id)).insights.brands).toEqual([
        { name: 'Acme', kind: 'own', count: 4 },
        { name: 'Rival', kind: 'listed', count: 0 },
      ]);
    });

    it('gives the credits back when every answer fails', async () => {
      const { service, provider, open, left, checks } = setup();
      const { id } = await service.startCheck('org', body);
      provider(() => nothing('failed'));

      expect((await open(id)).status).toBe('failed');
      expect((await open(id)).status).toBe('failed');

      expect(await left()).toBe(300);
      expect(checks[0].credits).toBe(0);
    });

    it('charges only the answers that did not fail', async () => {
      const { service, provider, open, left } = setup();
      const questions = Array.from({ length: 10 }, (_, i) => `Question ${i}?`);
      const { id } = await service.startCheck('org', {
        ...body,
        questions,
        engines: ['chatgpt', 'gemini', 'google_ai_overview'],
      });
      expect(await left()).toBe(270);
      provider((engine, question) =>
        engine === 'chatgpt' && question === questions[0]
          ? answered('Acme.')
          : nothing('failed')
      );

      expect((await open(id)).status).toBe('done');
      await open(id);

      expect(await left()).toBe(299);
      expect((await service.getChecks('org')).checks[0].credits).toBe(1);
    });

    it('lets the next reader settle a check whose ending crashed', async () => {
      const { service, provider, open, left, end, checks } = setup();
      const { id } = await service.startCheck('org', body);
      provider((engine) =>
        engine === 'chatgpt' ? answered('Acme.') : nothing('failed')
      );
      end.mockRejectedValueOnce(new Error('database down'));

      await expect(open(id)).rejects.toThrow('database down');
      expect(checks[0].status).toBe('running');
      expect(await left()).toBe(296);

      expect((await open(id)).status).toBe('done');
      expect(await left()).toBe(298);
    });

    it('does not fail a paid question because its task id was not saved', async () => {
      const { service, save, answers } = setup();
      save.mockRejectedValueOnce(new Error('database down'));

      await service.startCheck('org', body);

      expect(answers[0].status).toBe('pending');
      expect(answers.slice(1).every((a) => a.taskId)).toBe(true);
    });

    it('keeps the charge when an assistant had nothing to say', async () => {
      const { service, provider, open, left } = setup();
      const { id } = await service.startCheck('org', body);
      provider(() => nothing('no_answer'));

      expect((await open(id)).status).toBe('done');
      expect(await left()).toBe(296);
    });

    it('asks the provider once when two people look at the same time', async () => {
      const { service, read, later } = setup();
      const { id } = await service.startCheck('org', body);
      later();

      await Promise.all([
        service.getCheck('org', id),
        service.getCheck('org', id),
      ]);

      expect(read).toHaveBeenCalledTimes(4);
    });

    it('does not let a slow reader overwrite an answer', async () => {
      const { service, read, later, open } = setup();
      const { id } = await service.startCheck('org', {
        ...body,
        questions: [body.questions[0]],
        engines: ['chatgpt'],
      });
      let finish: (answer: AiAnswer) => void;
      read.mockImplementationOnce(
        () => new Promise<AiAnswer>((resolve) => (finish = resolve))
      );
      read.mockImplementation(async () => answered('Acme.'));

      later();
      const slow = service.getCheck('org', id);
      await new Promise((resolve) => setImmediate(resolve));
      await open(id);
      finish!(nothing('failed'));

      expect((await slow).answers[0]).toMatchObject({
        status: 'answered',
        answer: 'Acme.',
      });
    });

    it('keeps an answer whose late read fails, and takes it on the next', async () => {
      const { service, read, provider, open, age, left } = setup();
      const { id } = await service.startCheck('org', body);
      age(5 * 60);
      read.mockRejectedValue(new DataforseoError('down', 500));

      expect((await open(id)).status).toBe('running');

      provider(() => answered('Acme.'));
      const check = await open(id);
      expect(check.status).toBe('done');
      expect(check.answers.map((a) => a.status)).toEqual(
        Array(4).fill('answered')
      );
      expect(await left()).toBe(296);
    });

    it('gives up an answer that cannot be read only after a day', async () => {
      const { service, read, open, age, left } = setup();
      const { id } = await service.startCheck('org', body);
      read.mockRejectedValue(new DataforseoError('down', 500));

      age(23 * 60);
      expect((await open(id)).status).toBe('running');

      age(2 * 60);
      expect((await open(id)).status).toBe('failed');
      expect(await left()).toBe(300);
    });

    it('gives up an answer still pending after an hour', async () => {
      const { service, open, age } = setup();
      const { id } = await service.startCheck('org', body);

      age(61);

      expect((await open(id)).status).toBe('failed');
    });

    it('gives up a question that was never submitted after 2 minutes', async () => {
      const { service, answers, open, age } = setup();
      const { id } = await service.startCheck('org', body);
      answers[0].taskId = null;

      age(1);
      expect((await open(id)).answers[0].status).toBe('pending');

      age(2);
      const check = await open(id);
      expect(check.answers.map((a) => a.status)).toEqual([
        'failed',
        'pending',
        'pending',
        'pending',
      ]);
      expect(check.status).toBe('running');
    });

    it('still takes the answers of a check that is read late', async () => {
      const { service, provider, open, age } = setup();
      const { id } = await service.startCheck('org', body);
      provider(() => answered('Acme.'));

      age(300);

      expect((await open(id)).status).toBe('done');
    });

    it('closes an old check from the list and gives the credits back', async () => {
      const { service, age, later, left, checks } = setup();
      await service.startCheck('org', body);
      later();
      expect(await left()).toBe(296);
      expect(checks[0].status).toBe('running');

      age(61);
      later();

      expect(await left()).toBe(300);
      expect(checks[0].status).toBe('failed');
    });
  });

  describe('looking for other brands', () => {
    const one = {
      ...body,
      questions: [body.questions[0]],
      engines: ['chatgpt' as const],
    };

    it('keeps the recommended names the answer says, besides the known', async () => {
      const { service, provider, open, recommend, answers } = setup();
      const { id } = await service.startCheck('org', body);
      provider((engine) =>
        engine === 'chatgpt'
          ? answered('Buffer, Acme or Rival.')
          : nothing('no_answer')
      );
      recommend.mockResolvedValue(['Acme', 'Rival', 'Buffer', 'Invented']);

      await open(id);
      await open(id);

      // once for each of the two answers, none for the other two
      expect(recommend).toHaveBeenCalledTimes(2);
      expect(recommend).toHaveBeenCalledWith('Buffer, Acme or Rival.', [
        'Acme',
        'Rival',
      ]);
      expect(answers.map((a) => a.others)).toEqual([
        '["Buffer"]',
        null,
        '["Buffer"]',
        null,
      ]);
    });

    it.each([
      ['the model fails', () => Promise.reject(new Error('429'))],
      ['the model sends garbage', () => Promise.resolve({} as any)],
      [
        'there is no key',
        () => Promise.reject(new Error('OPENAI_API_KEY is not set')),
      ],
    ])(
      'keeps the answer and the charge when %s',
      async (_, reply) => {
        const { service, provider, open, left, recommend, answers } = setup();
        const { id } = await service.startCheck('org', one);
        provider(() => answered('Buffer.'));
        recommend.mockImplementation(reply);

        const check = await open(id);

        expect(check.status).toBe('done');
        expect(check.answers[0]).toMatchObject({
          status: 'answered',
          answer: 'Buffer.',
        });
        // unknown, which is not the same as nobody
        expect(answers[0].others).toBeNull();
        expect(check.insights.gaps).toEqual([
          { question: one.questions[0], brands: null },
        ]);
        expect(await left()).toBe(299);
        expect(console.error).toHaveBeenCalledWith(
          expect.stringContaining('other brands'),
          expect.anything()
        );
      }
    );

    it('says nobody was named only when the model said so', async () => {
      const { service, provider, open, answers } = setup();
      const { id } = await service.startCheck('org', one);
      provider(() => answered('Nothing to recommend.'));

      const check = await open(id);

      expect(answers[0].others).toBe('[]');
      expect(check.insights.gaps).toEqual([
        { question: one.questions[0], brands: [] },
      ]);
    });

    it('keeps the answer and the charge when the names cannot be saved', async () => {
      const { service, provider, open, left, saveOthers } = setup();
      const { id } = await service.startCheck('org', one);
      provider(() => answered('Buffer.'));
      saveOthers.mockRejectedValue(new Error('database down'));

      expect((await open(id)).status).toBe('done');
      expect(await left()).toBe(299);
    });

    it('saves the answer before it asks the model', async () => {
      const { service, provider, open, recommend, answers } = setup();
      const { id } = await service.startCheck('org', one);
      provider(() => answered('Buffer.'));
      let seen: string | undefined;
      recommend.mockImplementation(async () => {
        seen = answers[0].status;
        return [];
      });

      await open(id);

      expect(seen).toBe('answered');
    });

    it.each([
      ['reading the balance', 61, (s: SeoService) => s.credits('org')],
      ['starting a check', 0, (s: SeoService) => s.startCheck('org', body)],
    ])(
      'asks no model when %s closes an old check',
      async (_, minutes, action) => {
        const { service, provider, recommend, answers, checks, age, later } =
          setup();
        await service.startCheck('org', one);
        provider(() => answered('Buffer.'));
        age(minutes);
        later();

        await action(service);

        expect(checks[0].status).toBe('done');
        expect(answers[0]).toMatchObject({
          status: 'answered',
          answer: 'Buffer.',
          others: null,
        });
        expect(recommend).not.toHaveBeenCalled();
      }
    );

    it('asks once when two readers collect the same answer', async () => {
      const { service, read, later, open, recommend } = setup();
      const { id } = await service.startCheck('org', one);
      let finish: (answer: AiAnswer) => void;
      read.mockImplementationOnce(
        () => new Promise<AiAnswer>((resolve) => (finish = resolve))
      );
      read.mockImplementation(async () => answered('Buffer.'));

      later();
      const slow = service.getCheck('org', id);
      await new Promise((resolve) => setImmediate(resolve));
      await open(id);
      finish!(answered('Buffer.'));
      await slow;

      expect(recommend).toHaveBeenCalledTimes(1);
    });
  });

  describe('against a provider that hangs', () => {
    const calls = { submit: 0, read: 0, open: 0, most: 0 };

    const hang = ({ takesQuestions = true } = {}) =>
      jest.spyOn(global, 'fetch').mockImplementation((url, init) => {
        const submit = String(url).endsWith('/task_post');
        calls[submit ? 'submit' : 'read']++;
        if (submit && takesQuestions) {
          const [{ tag }] = JSON.parse(init!.body as string);
          return Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              status_code: 20000,
              tasks: [{ id: tag, status_code: 20100, cost: 0.001 }],
            }),
          } as Response);
        }
        calls.most = Math.max(calls.most, ++calls.open);
        return new Promise((_, reject) =>
          init!.signal!.addEventListener('abort', () => {
            calls.open--;
            reject(init!.signal!.reason);
          })
        );
      });

    const watch = (promise: Promise<unknown>) => {
      const seen = { over: false };
      const over = () => (seen.over = true);
      promise.then(over, over);
      return seen;
    };
    const pass = (seconds: number) =>
      jest.advanceTimersByTimeAsync(seconds * 1000);

    const largest: StartSeoCheckDto = {
      ...body,
      questions: Array.from({ length: 10 }, (_, i) => `Question ${i}?`),
      engines: ['chatgpt', 'gemini', 'google_ai_overview'],
    };

    beforeEach(() => {
      Object.assign(calls, { submit: 0, read: 0, open: 0, most: 0 });
      jest.useFakeTimers();
      // Node's own timeout signal runs on a clock a test cannot move
      jest.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(new Error('timed out')), ms);
        return controller.signal;
      });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('answers six polls with one round of calls, inside 10 seconds', async () => {
      hang();
      const { service } = setup({ provider: new DataforseoService() });
      const { id } = await service.startCheck('org', body);

      const polls = [];
      for (let i = 0; i < 6; i++) {
        polls.push(watch(service.getCheck('org', id)));
        await pass(1.5);
      }
      await pass(1);

      expect(calls.read).toBe(4);
      expect(polls.map((p) => p.over)).toEqual(Array(6).fill(true));
    });

    it('never reads an answer again while a read of it is open', async () => {
      hang();
      const { service } = setup({ provider: new DataforseoService() });
      const { id } = await service.startCheck('org', body);

      for (let i = 0; i < 20; i++) {
        watch(service.getCheck('org', id));
        await pass(2);
      }

      expect(calls.read).toBeGreaterThan(4);
      expect(calls.most).toBe(4);
    });

    it('reads every answer of the largest check at once', async () => {
      hang();
      const { service } = setup({ provider: new DataforseoService() });
      const { id } = await service.startCheck('org', largest);

      const poll = watch(service.getCheck('org', id));
      await pass(10);

      expect(calls.most).toBe(30);
      expect(poll.over).toBe(true);
    });

    it('ends a start within half a minute and never sends a question twice', async () => {
      hang({ takesQuestions: false });
      const { service, checks, left } = setup({
        provider: new DataforseoService(),
      });

      const start = watch(service.startCheck('org', largest));
      await pass(25);

      expect(start.over).toBe(true);
      expect(calls.submit).toBe(30);
      expect(checks[0]).toMatchObject({ status: 'failed', credits: 0 });
      await service.getCheck('org', checks[0].id);
      expect(calls.submit).toBe(30);
      expect(await left()).toBe(300);
    });

    const after = <T>(seconds: number, value: T) =>
      new Promise<T>((resolve) =>
        setTimeout(() => resolve(value), seconds * 1000)
      );
    const failsAfter = (seconds: number) =>
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timed out')), seconds * 1000)
      );
    // the model's client gives up after 10 seconds, so that is its slowest
    const modelCalls = (seconds: number, fails = true) => {
      const seen = { open: 0, most: 0 };
      const call = () => {
        seen.most = Math.max(seen.most, ++seen.open);
        const reply: Promise<string[]> = fails
          ? failsAfter(seconds)
          : after(seconds, []);
        return reply.finally(() => seen.open--);
      };
      return { seen, call };
    };

    it('lets no second reader close a check the first is still asking about', async () => {
      const { service, read, recommend, checks } = setup();
      const { id } = await service.startCheck('org', body);
      // the slowest a round can be
      read.mockImplementation(() => after(7.9, answered('Buffer.')));
      recommend.mockImplementation(modelCalls(10).call);

      const first = watch(service.getCheck('org', id));
      await pass(12);
      const second = await service.getCheck('org', id);

      // it sees every answer, on a check that is still running
      expect(second.status).toBe('running');
      expect(second.answers.map((a) => a.status)).toEqual(
        Array(4).fill('answered')
      );
      expect(read).toHaveBeenCalledTimes(4);
      await pass(6);
      expect(first.over).toBe(true);
      expect(checks[0].status).toBe('done');
    });

    it('asks 5 at a time and no longer than its lock lasts', async () => {
      const { service, read, recommend, answers, checks } = setup();
      const { id } = await service.startCheck('org', largest);
      read.mockImplementation(() => after(7.9, answered('Buffer.')));
      const model = modelCalls(10);
      recommend.mockImplementation(model.call);

      const poll = watch(service.getCheck('org', id));
      await pass(18);

      expect(poll.over).toBe(true);
      expect(model.seen.most).toBe(5);
      // the other 25 would have run past the lock, they stay unknown
      expect(recommend).toHaveBeenCalledTimes(5);
      expect(answers.map((a) => a.others)).toEqual(Array(30).fill(null));
      expect(checks[0].status).toBe('done');
    });

    it('asks about every answer of the largest check when the model is well', async () => {
      const { service, read, recommend, answers } = setup();
      const { id } = await service.startCheck('org', largest);
      read.mockImplementation(async () => answered('Buffer.'));
      const model = modelCalls(1.5, false);
      recommend.mockImplementation(model.call);

      const poll = watch(service.getCheck('org', id));
      await pass(10);

      expect(poll.over).toBe(true);
      expect(model.seen.most).toBe(5);
      expect(answers.map((a) => a.others)).toEqual(Array(30).fill('[]'));
    });

    it('starts the next round 10 seconds after the last one began', async () => {
      const { service, read } = setup();
      const { id } = await service.startCheck('org', body);
      read.mockImplementation(() => after(3, { state: 'pending' as const }));

      watch(service.getCheck('org', id));
      await pass(9);
      watch(service.getCheck('org', id));
      expect(read).toHaveBeenCalledTimes(4);

      await pass(2);
      watch(service.getCheck('org', id));
      await pass(0);
      expect(read).toHaveBeenCalledTimes(8);
    });

    it('closes old work in the time the reads take, for whoever needs the balance', async () => {
      const { service, read, recommend, age } = setup();
      await service.startCheck('org', body);
      age(61);
      read.mockImplementation(() => after(7.9, answered('Buffer.')));
      recommend.mockImplementation(modelCalls(10).call);

      const balance = watch(service.credits('org'));
      await pass(8);

      // a rank check waits 50 seconds more, inside the 60 of a request
      expect(balance.over).toBe(true);
    });

    it('holds the start lock for as long as the slowest start', async () => {
      const { service, read, submit, recommend } = setup();
      await service.startCheck('org', body);
      read.mockImplementation(() => after(7.9, answered('Buffer.')));
      recommend.mockImplementation(modelCalls(10).call);
      submit.mockImplementation(() => failsAfter(20));

      const start = watch(service.startCheck('org', body));
      await pass(27);
      await expect(service.startCheck('org', body)).rejects.toMatchObject({
        status: 429,
        message: 'Another check is being started',
      });
      await pass(2);

      expect(start.over).toBe(true);
    });

    it('does not hold the list or a new check long on an old one', async () => {
      hang();
      const { service, age } = setup({ provider: new DataforseoService() });
      await service.startCheck('org', body);
      age(61);

      const list = watch(service.getChecks('org'));
      await pass(10);
      expect(list.over).toBe(true);

      const start = watch(service.startCheck('org', body));
      await pass(10);
      expect(start.over).toBe(true);
    });
  });

  it('hides a check from other workspaces', async () => {
    const { service } = setup();
    const { id } = await service.startCheck('org', body);

    await expect(service.getCheck('other', id)).rejects.toMatchObject(
      status(404)
    );
    expect((await service.getChecks('other')).checks).toEqual([]);
  });

  describe('what to do next', () => {
    const video = (question: string) => ({
      kind: 'video',
      title: 'Make a video that answers this',
      why: 'AI did not name you for this question.',
      question,
      domain: null,
    });
    const [BEST, CHEAP] = body.questions;

    // a finished check where no answer names Acme
    const finished = async (world: ReturnType<typeof setup>) => {
      world.provider(() => answered('Rival is popular.', 'reddit.com'));
      const { id } = await world.service.startCheck('org', body);
      await world.open(id);
      return id;
    };

    it('is made once from a finished check and kept', async () => {
      const world = setup();
      const id = await finished(world);
      world.toDo.mockResolvedValue([video(CHEAP), video('Never asked?')]);

      const list = {
        todos: [
          {
            id: '1',
            kind: 'video',
            title: 'Make a video that answers this',
            why: 'AI did not name you for this question.',
            question: CHEAP,
          },
        ],
        making: false,
      };
      expect(await world.service.getTodos('org', id)).toEqual(list);
      expect(await world.service.getTodos('org', id)).toEqual(list);

      expect(world.toDo).toHaveBeenCalledTimes(1);
      expect(world.toDo.mock.calls[0][0]).toMatchObject({
        brand: 'Acme',
        score: { percent: 0, named_in_answers: 0, answers: 4 },
        questions: [BEST, CHEAP],
      });
      expect(JSON.stringify(world.toDo.mock.calls[0][0])).not.toContain(
        'Rival is popular.'
      );
      expect(world.charge).toHaveBeenCalledTimes(1);
    });

    it('keeps an empty list as made', async () => {
      const world = setup();
      const id = await finished(world);

      expect((await world.service.getTodos('org', id)).todos).toEqual([]);
      expect((await world.service.getTodos('org', id)).todos).toEqual([]);
      expect(world.toDo).toHaveBeenCalledTimes(1);
    });

    it('asks nothing about a check that is still running', async () => {
      const world = setup();
      const { id } = await world.service.startCheck('org', body);

      expect(await world.service.getTodos('org', id)).toEqual({
        todos: null,
        making: false,
      });
      expect(world.toDo).not.toHaveBeenCalled();
    });

    it('has nothing to suggest when no assistant answered', async () => {
      const world = setup();
      world.provider(() => nothing('no_answer'));
      const { id } = await world.service.startCheck('org', body);
      await world.open(id);

      expect((await world.service.getTodos('org', id)).todos).toEqual([]);
      expect(world.toDo).not.toHaveBeenCalled();
    });

    it('asks a failing model three times and no more', async () => {
      const world = setup();
      const id = await finished(world);
      world.toDo.mockRejectedValue(new Error('down'));

      for (let read = 0; read < 5; read++) {
        expect(await world.service.getTodos('org', id)).toEqual({
          todos: null,
          making: false,
        });
      }

      expect(world.toDo).toHaveBeenCalledTimes(3);
    });

    it('saves what a later try brings', async () => {
      const world = setup();
      const id = await finished(world);
      world.toDo
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValue([video(BEST)]);

      expect((await world.service.getTodos('org', id)).todos).toBeNull();
      expect((await world.service.getTodos('org', id)).todos).toHaveLength(1);
    });

    it('asks once when two read at the same moment', async () => {
      const world = setup();
      const id = await finished(world);
      let reply: (items: any[]) => void = () => undefined;
      world.toDo.mockImplementation(
        () => new Promise((resolve) => (reply = resolve))
      );

      const first = world.service.getTodos('org', id);
      await new Promise((resolve) => setImmediate(resolve));
      const second = await world.service.getTodos('org', id);
      reply([video(BEST)]);

      expect(second).toEqual({ todos: null, making: true });
      expect((await first).todos).toHaveLength(1);
      expect(world.toDo).toHaveBeenCalledTimes(1);
    });

    it('is not shown to another workspace, or with the switch off', async () => {
      const world = setup();
      const id = await finished(world);

      await expect(world.service.getTodos('other', id)).rejects.toMatchObject(
        status(404)
      );
      delete process.env.POST0_SEO_ENABLED;
      await expect(world.service.getTodos('org', id)).rejects.toMatchObject(
        status(404)
      );
      expect(world.toDo).not.toHaveBeenCalled();
    });
  });

  describe('suggesting questions', () => {
    const ask = {
      brand: 'Acme',
      domain: 'acme.com',
      description: 'Schedules social posts',
    };
    const questions = [
      ' Which tool schedules posts? ',
      'Which tool schedules posts?',
      'What is cheapest?',
      'Who has the best calendar?',
      'ok',
      'How do I plan a week of posts?',
      'What works for a small team?',
      'A sixth question?',
    ];

    it('returns five different questions', async () => {
      const { service, suggest } = setup();
      suggest.mockResolvedValue({ questions });

      expect(await service.suggestQuestions('org', ask)).toEqual({
        questions: [
          'Which tool schedules posts?',
          'What is cheapest?',
          'Who has the best calendar?',
          'How do I plan a week of posts?',
          'What works for a small team?',
        ],
      });
      expect(suggest).toHaveBeenCalledWith(
        'Acme',
        'acme.com',
        'Schedules social posts'
      );
    });

    it('fails instead of returning fewer', async () => {
      const { service, suggest } = setup();
      suggest.mockResolvedValue({ questions: questions.slice(0, 4) });

      await expect(
        service.suggestQuestions('org', ask)
      ).rejects.toMatchObject(status(500));
    });

    it('stops after 50 a day for one workspace', async () => {
      const { service, suggest } = setup();
      suggest.mockResolvedValue({ questions });
      for (let i = 0; i < 50; i++) {
        await service.suggestQuestions('org', ask);
      }

      await expect(
        service.suggestQuestions('org', ask)
      ).rejects.toMatchObject(status(429));
      await service.suggestQuestions('other', ask);
      expect(suggest).toHaveBeenCalledTimes(51);
    });
  });
});
