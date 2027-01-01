import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { readPage } from '@post0/nestjs-libraries/site-check/site-check.page';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { LaunchProductDto } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.dto';
import { launchpadBadge } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { LaunchpadService } from './launchpad.service';

let mockDescribed = 0;
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async () => ++mockDescribed,
    expire: jest.fn(),
  },
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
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
  UploadFactory: {
    createStorage: () => ({
      publicUrl: (file: string) => `https://files.test/${file}`,
    }),
  },
}));

// no real DNS in tests: only its answer for a private address matters here
jest.mock(
  '@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator',
  () => ({
    ...jest.requireActual(
      '@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator'
    ),
    isSafePublicHttpsUrl: async (url: string) =>
      /^https:\/\/\w+\.test/.test(url),
  })
);

dayjs.extend(utc);

const env = process.env;
// a Thursday
const NOW = '2031-01-09T10:00:00Z';
const row = (data: object = {}) => ({
  id: 'p1',
  name: 'Tidemark',
  slug: 'tidemark',
  week: '2031-01-06',
  hiddenAt: null as Date | null,
  _count: { votes: 3 },
  ...data,
});
const body: LaunchProductDto = {
  url: 'https://www.tidemark.app/?utm_source=x&id=7',
  name: 'Tidemark',
  tagline: 'Tells surfers the best hour to go out',
  description: 'You pick your beaches once and get one message a day.',
  categories: ['Other'],
  price: 'free',
};

const setup = (
  repository: object = {},
  others: { media?: object; page?: string } = {}
) => {
  const db = {
    getBySite: jest.fn().mockResolvedValue(null),
    isSlugTaken: jest.fn().mockResolvedValue(null),
    countAfter: jest.fn().mockResolvedValue(0),
    create: jest.fn(async (data) => row(data)),
    getById: jest.fn().mockResolvedValue(row()),
    vote: jest.fn(),
    unvote: jest.fn(),
    countVotes: jest.fn().mockResolvedValue(4),
    getMaker: jest.fn().mockResolvedValue(null),
    ...repository,
  };
  const media = {
    uploadFromUrl: jest
      .fn()
      .mockResolvedValue({ path: 'https://files.test/orgs/o1/a.png' }),
    ...others.media,
  };
  const notifications = { sendEmail: jest.fn() };
  // says nothing unless a test makes it
  const openai = {
    describeProduct: jest
      .fn()
      .mockResolvedValue({ tagline: '', categories: [] }),
  };
  const site = new SiteCheckService();
  jest.spyOn(site, 'visit').mockImplementation(async (address) => ({
    url: site.address(address, true),
    page: readPage(Buffer.from(others.page ?? ''), 'text/html; charset=utf-8'),
  }));
  return {
    db,
    media,
    notifications,
    openai,
    service: new LaunchpadService(
      db as any,
      site,
      media as any,
      notifications as any,
      openai as any
    ),
  };
};

beforeEach(() => {
  mockDescribed = 0;
  process.env = { ...env, POST0_LAUNCHPAD_URL: 'https://launch.test' };
  jest.useFakeTimers({ now: new Date(NOW) });
});
afterEach(() => {
  process.env = env;
  jest.useRealTimers();
});

describe('the launch site', () => {
  it('is not found while it is switched off', async () => {
    process.env.POST0_LAUNCHPAD_URL = '';
    const { service, db } = setup();

    for (const call of [
      () => service.getWeek(),
      () => service.getProduct('tidemark'),
      () => service.read('tidemark.app'),
      () => service.launch('o1', body),
      () => service.getMine('o1'),
      () => service.vote('u1', 'p1', true),
      () => service.getVotes('u1'),
      () => service.getForReview(),
      () => service.review('p1', { hidden: true }),
      () => service.remove('o1', 'p1'),
    ]) {
      await expect(call()).rejects.toMatchObject({ status: 404 });
    }
    await service.sendLiveEmails();
    expect(db.create).not.toHaveBeenCalled();
  });

  it('launches on the next Monday, with a clean address', async () => {
    const { service, db } = setup();
    await service.launch('o1', {
      ...body,
      // sent along by somebody who read the code
      ...{ hiddenAt: null, votes: { create: [{}] }, id: 'mine' },
    });

    const [data] = db.create.mock.calls[0];
    expect(data).toMatchObject({
      organizationId: 'o1',
      url: 'https://www.tidemark.app/?id=7',
      site: 'tidemark.app',
      slug: 'tidemark',
      week: '2031-01-13',
    });
    expect(data).not.toHaveProperty('votes');
    expect(data).not.toHaveProperty('hiddenAt');
    expect(data).not.toHaveProperty('id');
  });

  it('tells apps in a store apart', async () => {
    const { service, db } = setup();
    const url = 'https://play.google.com/store/apps/details?id=app.tidemark';
    await service.launch('o1', { ...body, url: `${url}&utm_source=x` });
    expect(db.create.mock.calls[0][0].site).toBe(url.slice(8));
  });

  it('launches a product once, and three at a time', async () => {
    const known = setup({ getBySite: jest.fn().mockResolvedValue({}) });
    await expect(known.service.launch('o1', body)).rejects.toMatchObject({
      status: 409,
    });
    const busy = setup({ countAfter: jest.fn().mockResolvedValue(3) });
    await expect(busy.service.launch('o1', body)).rejects.toMatchObject({
      status: 400,
    });
    expect(busy.media.uploadFromUrl).not.toHaveBeenCalled();
  });

  it('gives every product its own page address', async () => {
    const { service, db } = setup({
      isSlugTaken: jest.fn(async (slug) => (slug === 'new-2' ? {} : null)),
    });
    await service.launch('o1', { ...body, name: 'New' });
    await service.launch('o1', { ...body, name: 'ニュースクー' });

    expect(db.create.mock.calls.map(([data]) => data.slug)).toEqual([
      'new-3',
      'tidemarkapp',
    ]);
  });

  it('shows only pictures from our own storage', async () => {
    const own = 'https://files.test/orgs/o1/logo.png';
    const { service, db, media } = setup();
    await service.launch('o1', {
      ...body,
      logo: own,
      picture: 'https://files.test/orgs/other/a.png',
    });
    expect(media.uploadFromUrl).toHaveBeenCalledTimes(1);
    expect(db.create.mock.calls[0][0]).toMatchObject({
      logo: own,
      picture: 'https://files.test/orgs/o1/a.png',
    });

    await service.launch('o1', { ...body, logo: 'http://10.0.0.1/a.png' });
    expect(media.uploadFromUrl).toHaveBeenCalledTimes(1);
    expect(db.create.mock.calls[1][0]).toMatchObject({ logo: null });

    const broken = setup(
      {},
      { media: { uploadFromUrl: jest.fn().mockRejectedValue(new Error()) } }
    );
    await broken.service.launch('o1', {
      ...body,
      logo: 'https://a.test/a.png',
    });
    expect(broken.db.create.mock.calls[0][0]).toMatchObject({ logo: null });
  });

  it('takes votes only in the week of the launch', async () => {
    const { service, db } = setup();
    expect(await service.vote('u1', 'p1', true)).toEqual({
      voted: true,
      votes: 4,
    });
    await service.vote('u1', 'p1', false);
    expect(db.unvote).toHaveBeenCalledWith('p1', 'u1');

    for (const [week, status] of [
      ['2030-12-30', 400],
      ['2031-01-13', 404],
    ]) {
      const other = setup({
        getById: jest.fn().mockResolvedValue(row({ week })),
      });
      await expect(other.service.vote('u1', 'p1', true)).rejects.toMatchObject({
        status,
      });
      expect(other.db.vote).not.toHaveBeenCalled();
    }
  });

  it('starts a week on Monday and shows no week before it starts', async () => {
    const { service } = setup({
      getWeek: jest.fn().mockResolvedValue([row()]),
    });
    const sunday = await service.getWeek(
      undefined,
      dayjs.utc('2031-01-12T23:59:00Z')
    );
    expect(sunday).toMatchObject({
      week: '2031-01-06',
      lastWeek: '2030-12-30',
      open: true,
    });
    expect(sunday.products[0].votes).toBe(3);
    expect(sunday.products[0]).not.toHaveProperty('hiddenAt');
    expect((await service.getWeek('2030-12-30')).open).toBe(false);
    await expect(service.getWeek('2031-01-13')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('gives the place once the week is over', async () => {
    const votes = [
      row({ id: 'a' }),
      row({ id: 'b', _count: { votes: 1 } }),
      row({ id: 'c', _count: { votes: 0 } }),
    ];
    const place = async (id: string, week: string, products = votes) =>
      (
        await setup({
          getBySlug: jest.fn().mockResolvedValue(row({ id, week })),
          getWeek: jest.fn().mockResolvedValue(products),
        }).service.getProduct('tidemark')
      ).place;
    expect(await place('b', '2030-12-30')).toBe(2);
    expect(await place('b', '2031-01-06')).toBeNull();
    expect(await place('c', '2030-12-30')).toBeNull();
    expect(await place('a', '2030-12-30', votes.slice(0, 1))).toBeNull();

    expect(launchpadBadge(2)).toContain('#2 of the week on');
    expect(launchpadBadge(4)).toContain('Launched on');
    expect(launchpadBadge(null)).toContain('Launched on');
  });

  it('fills in the form from the page of the product', async () => {
    const { service } = setup(
      {},
      {
        page: `<title>Tidemark | Know the best hour to surf</title>
<meta property="og:site_name" content="Tidemark">
<meta property="og:image" content="/cover.png">
<meta name="description" content="Tidemark sends one message a day. It has the wave height. A calendar for surfers.">
<link rel="icon" href="/favicon.svg"><link rel="apple-touch-icon" href="/touch.png">
<h1>Go out at the right time</h1>`,
      }
    );
    expect(await service.read('tidemark.app')).toEqual({
      url: 'https://tidemark.app/',
      name: 'Tidemark',
      tagline: 'Know the best hour to surf',
      description:
        'Tidemark sends one message a day. It has the wave height. A calendar for surfers.',
      logo: 'https://tidemark.app/touch.png',
      picture: 'https://tidemark.app/cover.png',
      categories: ['Productivity'],
      price: '',
    });
  });

  describe('with a model', () => {
    const page = `<title>Tidemark | Know the best hour to surf</title>
<meta name="description" content="Tidemark sends one message a day.">
${'<h1>Beach</h1>'.repeat(12)}`;
    const own = { tagline: 'Know the best hour to surf', categories: [] };
    const read = async (answer: object) => {
      const { service, openai } = setup({}, { page });
      openai.describeProduct.mockResolvedValue(answer);
      return { draft: await service.read('tidemark.app'), openai };
    };

    it('takes its tagline and categories, and the rest from the page', async () => {
      const { draft, openai } = await read({
        tagline: ' Tells surfers when to go out. ',
        categories: ['Health', 'Health', 'Other'],
        price: 'freemium',
      });
      expect(draft).toMatchObject({
        name: 'Tidemark',
        tagline: 'Tells surfers when to go out',
        description: 'Tidemark sends one message a day.',
        categories: ['Health'],
        price: 'freemium',
      });
      expect(openai.describeProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Tidemark',
          title: 'Tidemark | Know the best hour to surf',
          headings: Array(10).fill('Beach'),
        })
      );
    });

    it.each([
      ['nothing', ''],
      ['too long', 'a'.repeat(61)],
      ['a link', 'Surf at https://spam.test'],
      ['markup', '<b>Surf</b>'],
    ])(
      'keeps the words of the page over a tagline that is %s',
      async (_, tagline) => {
        expect((await read({ tagline, categories: [] })).draft).toMatchObject(
          own
        );
      }
    );

    it('fills in the form from the page when the model fails', async () => {
      jest.spyOn(console, 'error').mockImplementation();
      const { service, openai } = setup({}, { page });
      openai.describeProduct.mockRejectedValue(new Error('timeout'));
      expect(await service.read('tidemark.app')).toMatchObject(own);
    });

    it('is not asked past the cap of the day, or about an empty page', async () => {
      mockDescribed = 1000;
      const capped = await read({ tagline: 'Something else', categories: [] });
      expect(capped.draft).toMatchObject(own);
      expect(capped.openai.describeProduct).not.toHaveBeenCalled();

      mockDescribed = 0;
      const empty = setup({}, { page: '<title>Tidemark</title>' });
      await empty.service.read('tidemark.app');
      expect(empty.openai.describeProduct).not.toHaveBeenCalled();
    });
  });

  it('reads the app from a store page, and the address when there is no text', async () => {
    const store = setup(
      {},
      {
        page: `<title>Sourmate - Apps on Google Play</title>
<meta property="og:site_name" content="Google Play"><meta property="og:image" content="https://img.test/icon">`,
      }
    );
    expect(
      await store.service.read(
        'https://play.google.com/store/apps/details?id=a.b'
      )
    ).toMatchObject({
      url: 'https://play.google.com/store/apps/details?id=a.b',
      name: 'Sourmate',
      logo: 'https://img.test/icon',
      picture: null,
    });
    expect(await setup().service.read('oweowl.com')).toMatchObject({
      name: 'Oweowl',
      tagline: '',
      logo: null,
      categories: [],
    });
  });

  describe('emails to the maker', () => {
    const product = (id: string, email?: string) => ({
      id,
      name: '<b>Tidemark',
      tagline: 'Know the best hour',
      slug: id,
      organization: { users: email ? [{ user: { email } }] : [] },
    });
    beforeEach(() => {
      process.env.FRONTEND_URL = 'https://app.test';
      jest.spyOn(console, 'error').mockImplementation();
    });

    it('says when it goes live, and launches also when that fails', async () => {
      const { service, notifications } = setup({
        getMaker: jest.fn().mockResolvedValue(product('p1', 'a@a.test')),
      });
      await service.launch('o1', body);
      const [[to, subject, html, replyTo]] = notifications.sendEmail.mock.calls;
      expect(replyTo).toBe('hello@post0.ai');
      expect(html).toContain('https://x.com/shipsbyshane');
      expect(to).toBe('a@a.test');
      expect(subject).toBe('Tidemark launches on Monday 13 January');
      expect(html).toContain('the end of Sunday 19 January');
      expect(html).toContain('https://launch.test/mine?new=tidemark');

      const failing = setup({
        getMaker: jest.fn().mockRejectedValue(new Error()),
      });
      expect(await failing.service.launch('o1', body)).toMatchObject({
        slug: 'tidemark',
      });
    });

    it('tells each once that it is live, and goes on when one email fails', async () => {
      const { service, notifications, db } = setup({
        getUntold: jest
          .fn()
          .mockResolvedValue([
            product('a', 'a@a.test'),
            product('b', 'b@b.test'),
            product('c'),
            product('d', 'd@d.test'),
          ]),
        claimEmail: jest.fn(async (id) => id !== 'b'),
      }) as any;
      notifications.sendEmail.mockRejectedValueOnce(new Error());
      await service.sendLiveEmails();

      expect(db.getUntold).toHaveBeenCalledWith('2031-01-06', 'liveEmailAt');
      expect(
        notifications.sendEmail.mock.calls.map(([email]: string[]) => email)
      ).toEqual(['a@a.test', 'd@d.test']);
      const [, , html, replyTo] = notifications.sendEmail.mock.calls[1];
      expect(replyTo).toBe('hello@post0.ai');
      expect(html).toContain('https://x.com/shipsbyshane');
      expect(html).toContain('&lt;b&gt;Tidemark is live today.');
      expect(html).not.toContain('<b>Tidemark');
      const link = new URL(
        /https:\/\/app\.test[^"]+/.exec(html)![0].replace('&amp;', '&')
      );
      expect(link.searchParams.get('text')).toBe(
        '<b>Tidemark is live today.\n\nKnow the best hour.\n\nIt is on Launchcoco this week: https://launch.test/d'
      );
    });

    it('tells each how the week went, by the order on the site', async () => {
      const { service, notifications, db } = setup({
        getUntold: jest
          .fn()
          .mockResolvedValue([
            product('b', 'b@b.test'),
            product('c', 'c@c.test'),
          ]),
        getWeek: jest
          .fn()
          .mockResolvedValue([
            row({ id: 'a' }),
            row({ id: 'b', _count: { votes: 1 } }),
            row({ id: 'c', _count: { votes: 0 } }),
          ]),
        claimEmail: jest.fn().mockResolvedValue(true),
      }) as any;
      await service.sendResultEmails();

      expect(db.getUntold).toHaveBeenCalledWith('2030-12-30', 'resultEmailAt');
      expect(db.getWeek).toHaveBeenCalledTimes(1);
      const [[, second, votes], [, third, none]] =
        notifications.sendEmail.mock.calls;
      expect(second).toBe('<b>Tidemark finished number 2 on Launchcoco');
      expect(votes).toContain('1 vote, among 3 products that week.');
      expect(third).toBe('The launch week of <b>Tidemark is over');
      expect(none).toContain('Voting is closed now.');
      expect(none).toContain('https://launch.test/?week=2030-12-30');
    });

    it('sends nothing while the site is switched off', async () => {
      const { service, db } = setup({ getUntold: jest.fn() }) as any;
      process.env.POST0_LAUNCHPAD_URL = '';
      await service.sendLiveEmails();
      await service.sendResultEmails();
      expect(db.getUntold).not.toHaveBeenCalled();
    });
  });
});
