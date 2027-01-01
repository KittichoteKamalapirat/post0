import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { LaunchProductDto } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.dto';
import { LaunchpadRepository } from './launchpad.repository';
import { LaunchpadService } from './launchpad.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/media/media.service',
  () => ({ MediaService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

dayjs.extend(utc);

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('the launch site in PostgreSQL', () => {
  let db: PrismaClient;
  let service: LaunchpadService;
  const sendEmail = jest.fn();
  const env = process.env;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
    const table = { model: db } as any;
    service = new LaunchpadService(
      new LaunchpadRepository(table, table),
      new SiteCheckService(),
      {} as any,
      { sendEmail } as any,
      {} as any
    );
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(async () => {
    process.env = { ...env, POST0_LAUNCHPAD_URL: 'https://launch.test' };
    sendEmail.mockReset();
    // everybody shares one list, so every test starts it empty
    await db.launchpadProduct.deleteMany({});
  });
  afterEach(() => {
    process.env = env;
  });

  const person = async () => {
    const email = `${randomUUID()}@a.test`;
    const user = await db.user.create({ data: { email, timezone: 0 } });
    const org = await db.organization.create({
      data: {
        name: 'My workspace',
        users: { create: { userId: user.id, role: 'SUPERADMIN' } },
      },
    });
    return { user: user.id, org: org.id, email };
  };
  const body = (name: string): LaunchProductDto => ({
    url: `${name}.app`,
    name,
    tagline: 'Does one thing well',
    description: 'It does one thing, and it does it well.',
    categories: ['Other'],
    price: 'free',
  });
  const names = async () =>
    (await service.getWeek()).products.map(({ name, votes }) => [name, votes]);

  it('waits for its Monday, then is ranked by votes, one for each person', async () => {
    const [a, b] = [await person(), await person()];
    const first = await service.launch(a.org, body('first'));
    const second = await service.launch(b.org, body('second'));
    expect(await names()).toEqual([]);
    await expect(service.getProduct('first')).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.vote(a.user, first.id, true)).rejects.toMatchObject({
      status: 404,
    });

    await service.review(first.id, { now: true });
    await service.review(second.id, { now: true });
    await service.vote(a.user, second.id, true);
    await service.vote(a.user, second.id, true);
    await service.vote(b.user, second.id, true);
    expect(await names()).toEqual([
      ['second', 2],
      ['first', 0],
    ]);
    expect(await service.getVotes(a.user)).toEqual({ products: [second.id] });
    expect(await service.vote(b.user, second.id, false)).toEqual({
      voted: false,
      votes: 1,
    });
  });

  it('refuses the same product, also when it is sent twice at once', async () => {
    const { org } = await person();
    const answers = await Promise.allSettled([
      service.launch(org, body('same')),
      service.launch(org, { ...body('same'), url: 'https://www.same.app/' }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(answers.find(({ status }) => status === 'rejected')).toMatchObject({
      reason: { status: 409 },
    });
  });

  it('keeps a hidden product off the site for good', async () => {
    const [a, b] = [await person(), await person()];
    const { id } = await service.launch(a.org, body('spam'));
    await service.review(id, { now: true, hidden: true });

    expect(await names()).toEqual([]);
    await expect(service.vote(b.user, id, true)).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.remove(a.org, id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.launch(b.org, body('spam'))).rejects.toMatchObject({
      status: 409,
    });
    expect((await service.getMine(a.org)).products[0].state).toBe('hidden');
  });

  it('lets only its own workspace take a product down', async () => {
    const [a, b] = [await person(), await person()];
    const { id } = await service.launch(a.org, body('mine'));
    await service.review(id, { now: true });
    await service.vote(b.user, id, true);

    await expect(service.remove(b.org, id)).rejects.toMatchObject({
      status: 404,
    });
    await service.remove(a.org, id);
    expect(await names()).toEqual([]);
    // it has been live, so it cannot start over next week
    await expect(service.launch(a.org, body('mine'))).rejects.toMatchObject({
      status: 409,
    });

    const waiting = await service.launch(a.org, body('later'));
    await service.remove(a.org, waiting.id);
    await service.launch(a.org, body('later'));
  });

  it('emails the maker once at each step', async () => {
    const { org, email } = await person();
    const { id } = await service.launch(org, body('told'));
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toBe(email);
    sendEmail.mockClear();
    await service.sendLiveEmails();
    expect(sendEmail).not.toHaveBeenCalled();

    await service.review(id, { now: true });
    await service.sendLiveEmails();
    await service.sendLiveEmails();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][1]).toBe('told is live on Launchcoco');

    // the week is over
    sendEmail.mockClear();
    await service.sendResultEmails();
    expect(sendEmail).not.toHaveBeenCalled();
    await db.launchpadProduct.update({
      where: { id },
      data: {
        week: dayjs
          .utc()
          .subtract(((dayjs.utc().day() + 6) % 7) + 7, 'day')
          .format('YYYY-MM-DD'),
      },
    });
    await service.sendResultEmails();
    await service.sendResultEmails();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][1]).toBe('The launch week of told is over');
  });
});
