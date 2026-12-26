import dayjs from 'dayjs';
import {
  AiAnswer,
  DataforseoError,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { StartSeoCheckDto } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoService } from './seo.service';

const mockRedis = new Map<string, any>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async (key: string) => {
      mockRedis.set(key, (mockRedis.get(key) || 0) + 1);
      return mockRedis.get(key);
    },
    expire: async () => 1,
    set: async (key: string, value: string) => {
      if (mockRedis.has(key)) {
        return null;
      }
      mockRedis.set(key, value);
      return 'OK';
    },
    del: async (key: string) => mockRedis.delete(key),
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

// Keeps checks, answers and charges in memory, like the three tables do
const setup = ({ pro = true, configured = true } = {}) => {
  const checks: any[] = [];
  const answers: any[] = [];
  let charges: { id: string; org: string; at: Date; credits: number }[] = [];
  let refunds = 0;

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
  const charge = jest.fn(
    async (id: string, org: string, _type: string, credits: number) => {
      charges.push({ id, org, at: new Date(), credits });
    }
  );

  const service = new SeoService(
    {
      createCheck: async (organizationId: string, data: any, rows: any[]) => {
        const check = {
          id: `check-${checks.length + 1}`,
          organizationId,
          status: 'running',
          error: null,
          createdAt: new Date(),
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
      updatePendingAnswer: async (org: string, id: string, data: any) => {
        const answer = answers.find(
          (a) => a.id === id && a.status === 'pending' && owns(org, a.checkId)
        );
        if (answer) {
          Object.assign(answer, data);
        }
      },
      endCheck: async (org: string, id: string, data: any) => {
        const check = checks.find(
          (c) => c.id === id && c.status === 'running' && owns(org, id)
        );
        return !!check && !!Object.assign(check, data);
      },
    } as any,
    {
      enabled: () => configured,
      submitAiAnswer: submit,
      readAiAnswer: read,
    } as any,
    {
      usedCredits: async (org: string, from: dayjs.Dayjs) =>
        charges
          .filter((c) => c.org === org && !from.isAfter(c.at))
          .reduce((all, c) => all + c.credits, 0),
      chargeCredits: charge,
      refundCredits: async (org: string, id: string) => {
        refunds += charges.filter((c) => c.org === org && c.id === id).length;
        charges = charges.filter((c) => c.org !== org || c.id !== id);
      },
    } as any,
    { enabled: () => true, hasActivePro: async () => pro } as any,
    { suggestSeoQuestions: suggest } as any
  );

  const left = async (org = 'org') =>
    (await service.getChecks(org)).credits.left;
  const spend = (credits: number, at = new Date()) =>
    charges.push({ id: `spent-${charges.length}`, org: 'org', at, credits });
  // the 10 seconds of the reading lock pass
  const later = () => {
    for (const key of mockRedis.keys()) {
      if (key.startsWith('seoCollect:')) {
        mockRedis.delete(key);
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
  // what each submitted task answers, by question and engine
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
    later,
    age,
    open,
    provider,
    refunds: () => refunds,
  };
};

describe('SeoService', () => {
  beforeEach(() => {
    mockRedis.clear();
    process.env.POST0_SEO_ENABLED = 'true';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    delete process.env.POST0_SEO_ENABLED;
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

      mockRedis.clear();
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
      expect(await left()).toBe(296);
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
        overall: { answered: 3, named: 2, cited: 1 },
        engines: [
          { engine: 'chatgpt', answered: 2, named: 2, cited: 1 },
          { engine: 'google_ai_overview', answered: 1, named: 0, cited: 0 },
        ],
        rivals: [{ name: 'Rival', named: 2 }],
        domains: [
          { domain: 'reviews.com', count: 2 },
          { domain: 'docs.acme.com', count: 1 },
          { domain: 'other.net', count: 1 },
          { domain: 'rival.io', count: 1 },
        ],
      });
      expect((await service.getChecks('org')).checks[0]).toMatchObject({
        status: 'done',
        answers: 4,
        answered: 3,
        named: 2,
      });
    });

    it('gives the credits back once when every answer fails', async () => {
      const { service, provider, open, left, refunds } = setup();
      const { id } = await service.startCheck('org', body);
      provider(() => nothing('failed'));

      expect((await open(id)).status).toBe('failed');
      expect((await open(id)).status).toBe('failed');

      expect(await left()).toBe(300);
      expect(refunds()).toBe(1);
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

    it('asks again after a reading error, and gives up after an hour', async () => {
      const { service, read, open, age, left } = setup();
      const { id } = await service.startCheck('org', body);
      read.mockRejectedValue(new DataforseoError('down', 500));

      age(59);
      expect((await open(id)).status).toBe('running');

      age(2);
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

  it('hides a check from other workspaces', async () => {
    const { service } = setup();
    const { id } = await service.startCheck('org', body);

    await expect(service.getCheck('other', id)).rejects.toMatchObject(
      status(404)
    );
    expect((await service.getChecks('other')).checks).toEqual([]);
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
