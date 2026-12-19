import { Prisma } from '@prisma/client';
import { getSsrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import { InspirationService } from './inspiration.service';

const mockStorage = {
  uploadSimple: jest.fn(),
  removeFile: jest.fn(),
};
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => mockStorage },
}));

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: jest.fn(), set: jest.fn() },
}));
const mockRedis = ioRedis as unknown as { get: jest.Mock; set: jest.Mock };

// the jest stub of file-type sniffs nothing, a cover needs a real sniff
jest.mock('file-type', () => ({
  fileTypeFromBuffer: async (body: Buffer) =>
    body[0] === 0xff && body[1] === 0xd8
      ? { mime: 'image/jpeg', ext: 'jpg' }
      : body.subarray(0, 4).toString() === '<svg'
      ? { mime: 'image/svg+xml', ext: 'svg' }
      : undefined,
}));

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const TIKTOK = 'https://www.tiktok.com/@tiktok/video/7720388795207634207';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'i1',
  url: YOUTUBE,
  platform: 'youtube',
  title: 'A video',
  author: 'A channel',
  cover: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  note: null,
  usedAt: null,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  deletedAt: null,
  channels: [] as { integrationId: string }[],
  ...overrides,
});

const youtube = {
  identifier: 'youtube',
  name: 'YouTube',
  linkInformation: jest.fn(async (url: URL) =>
    url.hostname === 'www.youtube.com' || url.hostname === 'youtu.be'
      ? {
          url: YOUTUBE,
          title: 'A video',
          author: 'A channel',
          cover: {
            url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
            expires: false,
          },
        }
      : undefined
  ),
};
const tiktok = {
  identifier: 'tiktok',
  name: 'TikTok',
  linkInformation: jest.fn(async (url: URL) =>
    url.hostname === 'www.tiktok.com'
      ? {
          url: TIKTOK,
          title: 'A dance',
          author: '@tiktok',
          cover: {
            url: 'https://p16-sign-va.tiktokcdn.com/cover.jpeg?x-expires=1',
            expires: true,
          },
        }
      : undefined
  ),
};
const instagram = {
  identifier: 'instagram-standalone',
  name: 'Instagram',
  linkInformation: jest.fn(async () => undefined),
};

function setup() {
  const repository = {
    list: jest.fn(),
    getById: jest.fn(),
    getByUrl: jest.fn().mockResolvedValue(null),
    connectedChannelIds: jest.fn(async (_org: string, ids: string[]) =>
      ids.filter((id) => id.startsWith('mine-'))
    ),
    create: jest.fn(async (_org: string, values: any, channelIds: string[]) =>
      row({
        ...values,
        channels: channelIds.map((integrationId) => ({ integrationId })),
      })
    ),
    revive: jest.fn(),
    update: jest.fn().mockResolvedValue(true),
    remove: jest.fn(),
    restore: jest.fn(),
  };
  const manager = {
    getLinkInformationProviders: () => [instagram, tiktok, youtube],
  };
  const service = new InspirationService(repository as never, manager as never);
  return { service, repository };
}

// what the cover address answers, a new response for every request
const cover = (answer: () => Response | Error) =>
  jest.spyOn(global, 'fetch').mockImplementation(async () => {
    const response = answer();
    if (response instanceof Error) {
      throw response;
    }
    return response;
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockRedis.get.mockResolvedValue(null);
  mockStorage.uploadSimple.mockResolvedValue(
    'https://app.example/uploads/c.jpg'
  );
  mockStorage.removeFile.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('InspirationService links', () => {
  it('says which platforms Post0 saves when a link is not one of them', async () => {
    const { service } = setup();

    await expect(
      service.preview('org', 'https://example.com/video')
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        message: 'Post0 can save Instagram, TikTok and YouTube links.',
      }),
      status: 400,
    });
  });

  it.each([
    'Check this out https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'not a link',
    '',
  ])('does not take %p for a link', async (text) => {
    const { service } = setup();

    await expect(service.preview('org', text)).rejects.toMatchObject({
      status: 400,
    });
    expect(youtube.linkInformation).not.toHaveBeenCalled();
  });

  it('previews a link with what the platform shows and writes nothing', async () => {
    const { service, repository } = setup();

    await expect(service.preview('org', ` ${YOUTUBE}&t=5 `)).resolves.toEqual({
      url: YOUTUBE,
      platform: 'youtube',
      title: 'A video',
      author: 'A channel',
      cover: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      saved: null,
    });
    expect(repository.getByUrl).toHaveBeenCalledWith('org', YOUTUBE);
    expect(repository.create).not.toHaveBeenCalled();
    expect(mockStorage.uploadSimple).not.toHaveBeenCalled();
  });

  it('shows a link as saved only while it is not removed', async () => {
    const { service, repository } = setup();

    repository.getByUrl.mockResolvedValueOnce(
      row({ channels: [{ integrationId: 'mine-1' }] })
    );
    await expect(service.preview('org', YOUTUBE)).resolves.toMatchObject({
      saved: {
        id: 'i1',
        channelIds: ['mine-1'],
        createdAt: '2026-12-01T10:00:00.000Z',
        usedAt: null,
      },
    });

    repository.getByUrl.mockResolvedValueOnce(row({ deletedAt: new Date() }));
    await expect(service.preview('org', YOUTUBE)).resolves.toMatchObject({
      saved: null,
    });
  });

  it('keeps a lookup for ten minutes and answers the same link from it', async () => {
    const { service } = setup();
    const store = new Map<string, string>();
    mockRedis.get.mockImplementation(async (key: string) => store.get(key));
    mockRedis.set.mockImplementation(async (key: string, value: string) => {
      store.set(key, value);
    });

    await service.preview('org', YOUTUBE);
    await service.preview('org', YOUTUBE);

    expect(youtube.linkInformation).toHaveBeenCalledTimes(1);
    expect(mockRedis.set).toHaveBeenCalledWith(
      expect.stringMatching(/^inspiration:link:[0-9a-f]{64}$/),
      expect.any(String),
      'EX',
      600
    );
  });

  it('asks again when the platform named neither a title nor a cover', async () => {
    const { service } = setup();
    youtube.linkInformation.mockResolvedValueOnce({ url: YOUTUBE });

    await service.preview('org', YOUTUBE);

    expect(mockRedis.set).not.toHaveBeenCalled();
  });

  it('does not keep a link that no platform knows', async () => {
    const { service } = setup();

    await expect(
      service.preview('org', 'https://example.com/')
    ).rejects.toBeDefined();
    expect(mockRedis.set).not.toHaveBeenCalled();
  });
});

describe('InspirationService.save', () => {
  it('saves a new link with its note and channels and returns the contract shape', async () => {
    const { service, repository } = setup();

    const result = await service.save('org', {
      url: YOUTUBE,
      note: '  hook idea  ',
      channelIds: ['mine-1', 'mine-1', 'mine-2'],
    });

    expect(repository.create).toHaveBeenCalledWith(
      'org',
      {
        platform: 'youtube',
        url: YOUTUBE,
        title: 'A video',
        author: 'A channel',
        cover: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        note: 'hook idea',
      },
      ['mine-1', 'mine-2']
    );
    expect(result).toEqual({
      created: true,
      inspiration: {
        id: 'i1',
        url: YOUTUBE,
        platform: 'youtube',
        title: 'A video',
        author: 'A channel',
        cover: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        note: 'hook idea',
        usedAt: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        channelIds: ['mine-1', 'mine-2'],
      },
    });
    expect(Object.keys(result.inspiration).sort()).toEqual(
      [
        'author',
        'channelIds',
        'cover',
        'createdAt',
        'id',
        'note',
        'platform',
        'title',
        'url',
        'usedAt',
      ].sort()
    );
  });

  it('returns a link that is already saved as it was and writes nothing', async () => {
    const { service, repository } = setup();
    repository.getByUrl.mockResolvedValue(row({ note: 'first note' }));

    await expect(
      service.save('org', { url: YOUTUBE, note: 'another note' })
    ).resolves.toMatchObject({
      created: false,
      inspiration: { id: 'i1', note: 'first note' },
    });
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.revive).not.toHaveBeenCalled();
  });

  it('refuses a channel of another workspace', async () => {
    const { service, repository } = setup();

    await expect(
      service.save('org', { url: YOUTUBE, channelIds: ['mine-1', 'theirs-1'] })
    ).rejects.toMatchObject({ status: 400 });
    expect(repository.create).not.toHaveBeenCalled();
  });

  describe('cover', () => {
    it('is copied to the workspace storage when its address expires', async () => {
      const { service, repository } = setup();
      const fetched = cover(() => new Response(JPEG));

      await service.save('org', { url: TIKTOK });

      expect(fetched.mock.calls[0][0]).toBe(
        'https://p16-sign-va.tiktokcdn.com/cover.jpeg?x-expires=1'
      );
      expect((fetched.mock.calls[0][1] as any).dispatcher).toBe(
        getSsrfSafeDispatcher()
      );
      expect(mockStorage.uploadSimple).toHaveBeenCalledWith(
        `data:image/jpeg;base64,${JPEG.toString('base64')}`,
        'org'
      );
      expect(repository.create.mock.calls[0][1].cover).toBe(
        'https://app.example/uploads/c.jpg'
      );
    });

    it('is kept as the address when it does not expire', async () => {
      const { service, repository } = setup();
      const fetched = jest.spyOn(global, 'fetch');

      await service.save('org', { url: YOUTUBE });

      expect(fetched).not.toHaveBeenCalled();
      expect(mockStorage.uploadSimple).not.toHaveBeenCalled();
      expect(repository.create.mock.calls[0][1].cover).toBe(
        'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
      );
    });

    it.each([
      ['an error answer', () => new Response('gone', { status: 403 })],
      [
        'a file that is too big',
        () =>
          new Response(Buffer.concat([JPEG, Buffer.alloc(2 * 1024 * 1024)])),
      ],
      ['a file that is no image', () => new Response('<html></html>')],
      [
        'an image type that is not allowed',
        () => new Response('<svg onload=alert(1)>'),
      ],
      ['a request that fails', () => new Error('socket hang up')],
    ] as [string, () => Response | Error][])(
      'saves the link without a cover after %s',
      async (_name, answer) => {
        const { service, repository } = setup();
        cover(answer);

        const result = await service.save('org', { url: TIKTOK });

        expect(result.created).toBe(true);
        expect(mockStorage.uploadSimple).not.toHaveBeenCalled();
        expect(repository.create.mock.calls[0][1].cover).toBeUndefined();
      }
    );

    it('saves the link without a cover when the storage fails', async () => {
      const { service, repository } = setup();
      cover(() => new Response(JPEG));
      mockStorage.uploadSimple.mockRejectedValue(new Error('r2 down'));
      jest.spyOn(console, 'log').mockImplementation(() => undefined);

      await expect(service.save('org', { url: TIKTOK })).resolves.toMatchObject(
        {
          created: true,
        }
      );
      expect(repository.create.mock.calls[0][1].cover).toBeUndefined();
    });
  });

  describe('when a removed link is saved again', () => {
    it('revives it with the new note and channels and keeps the cover it has', async () => {
      const { service, repository } = setup();
      const removed = row({
        id: 'old',
        platform: 'tiktok',
        url: TIKTOK,
        cover: 'https://app.example/uploads/old.jpg',
        deletedAt: new Date(),
      });
      repository.getByUrl.mockResolvedValue(removed);
      repository.revive.mockResolvedValue(true);
      repository.getById.mockResolvedValue(
        row({ id: 'old', url: TIKTOK, note: 'again' })
      );
      const fetched = jest.spyOn(global, 'fetch');

      await expect(
        service.save('org', {
          url: TIKTOK,
          note: 'again',
          channelIds: ['mine-1'],
        })
      ).resolves.toMatchObject({
        created: true,
        inspiration: { id: 'old', note: 'again' },
      });

      expect(repository.revive).toHaveBeenCalledWith(
        'org',
        'old',
        expect.objectContaining({
          note: 'again',
          cover: 'https://app.example/uploads/old.jpg',
        }),
        ['mine-1']
      );
      expect(repository.create).not.toHaveBeenCalled();
      expect(fetched).not.toHaveBeenCalled();
    });
  });

  describe('when two requests save the same new link at once', () => {
    it('keeps what the first one saved and removes the cover the other copied', async () => {
      const { service, repository } = setup();
      const winner = row({ id: 'winner', url: TIKTOK, platform: 'tiktok' });
      repository.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        })
      );
      repository.getByUrl
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(winner);
      cover(() => new Response(JPEG));

      await expect(
        service.save('org', { url: TIKTOK, note: 'loser' })
      ).resolves.toEqual({
        created: false,
        inspiration: expect.objectContaining({ id: 'winner' }),
      });
      expect(mockStorage.removeFile).toHaveBeenCalledWith(
        'https://app.example/uploads/c.jpg'
      );
    });

    it('does not remove an address it only kept', async () => {
      const { service, repository } = setup();
      repository.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        })
      );
      repository.getByUrl
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(row());

      await service.save('org', { url: YOUTUBE });

      expect(mockStorage.removeFile).not.toHaveBeenCalled();
    });

    it('loses the same way when a removed link is revived by the other request', async () => {
      const { service, repository } = setup();
      repository.getByUrl
        .mockResolvedValueOnce(row({ deletedAt: new Date() }))
        .mockResolvedValueOnce(row({ note: 'winner' }));
      repository.revive.mockResolvedValue(false);

      await expect(
        service.save('org', { url: YOUTUBE })
      ).resolves.toMatchObject({
        created: false,
        inspiration: { note: 'winner' },
      });
    });

    it('fails other errors of a save', async () => {
      const { service, repository } = setup();
      repository.create.mockRejectedValue(new Error('connection lost'));

      await expect(service.save('org', { url: YOUTUBE })).rejects.toThrow(
        'connection lost'
      );
    });
  });
});

describe('InspirationService.update', () => {
  it('changes only what the request names', async () => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(row({ note: 'keep me' }));

    await service.update('org', 'i1', {});

    expect(repository.update).toHaveBeenCalledWith('org', 'i1', {}, undefined);
  });

  it('sets, trims and clears the note', async () => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(row());

    await service.update('org', 'i1', { note: '  new  ' });
    await service.update('org', 'i1', { note: '' });
    await service.update('org', 'i1', { note: null });

    expect(repository.update.mock.calls.map((call) => call[2])).toEqual([
      { note: 'new' },
      { note: null },
      { note: null },
    ]);
  });

  it('marks a link as used once and unused again', async () => {
    const { service, repository } = setup();
    const usedAt = new Date('2026-12-02T08:00:00.000Z');

    repository.getById.mockResolvedValue(row());
    await service.update('org', 'i1', { used: true });
    repository.getById.mockResolvedValue(row({ usedAt }));
    await service.update('org', 'i1', { used: true });
    await service.update('org', 'i1', { used: false });

    const [first, again, cleared] = repository.update.mock.calls.map(
      (call) => call[2].usedAt
    );
    expect(first).toBeInstanceOf(Date);
    expect(again).toBe(usedAt);
    expect(cleared).toBeNull();
  });

  it('replaces the channels, and clears them with an empty list', async () => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(row());

    await service.update('org', 'i1', { channelIds: ['mine-2'] });
    await service.update('org', 'i1', { channelIds: [] });

    expect(repository.update.mock.calls.map((call) => call[3])).toEqual([
      ['mine-2'],
      [],
    ]);
  });

  it('refuses a channel of another workspace', async () => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(row());

    await expect(
      service.update('org', 'i1', { channelIds: ['theirs-1'] })
    ).rejects.toMatchObject({ status: 400 });
    expect(repository.update).not.toHaveBeenCalled();
  });

  it.each([
    ['another workspace or an unknown id', null],
    ['a removed link', row({ deletedAt: new Date() })],
  ])('does not find %s', async (_name, found) => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(found);

    await expect(
      service.update('org', 'i1', { note: 'x' })
    ).rejects.toMatchObject({ status: 404 });
    expect(repository.update).not.toHaveBeenCalled();
  });
});

describe('InspirationService.remove and restore', () => {
  it('removes a link and answers with its id', async () => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(row());

    await expect(service.remove('org', 'i1')).resolves.toEqual({ id: 'i1' });
    expect(repository.remove).toHaveBeenCalledWith('org', 'i1');
  });

  it('answers the same when it is already removed', async () => {
    const { service, repository } = setup();
    repository.getById.mockResolvedValue(row({ deletedAt: new Date() }));

    await expect(service.remove('org', 'i1')).resolves.toEqual({ id: 'i1' });
  });

  it('restores a removed link as it was', async () => {
    const { service, repository } = setup();
    const removed = row({ deletedAt: new Date(), note: 'before' });
    repository.getById
      .mockResolvedValueOnce(removed)
      .mockResolvedValueOnce({ ...removed, deletedAt: null });

    await expect(service.restore('org', 'i1')).resolves.toMatchObject({
      id: 'i1',
      note: 'before',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
    expect(repository.restore).toHaveBeenCalledWith('org', 'i1');
  });

  it.each(['remove', 'restore'] as const)(
    'does not find a link of another workspace to %s',
    async (action) => {
      const { service, repository } = setup();
      repository.getById.mockResolvedValue(null);

      await expect(service[action]('org', 'other')).rejects.toMatchObject({
        status: 404,
      });
      expect(repository.remove).not.toHaveBeenCalled();
      expect(repository.restore).not.toHaveBeenCalled();
    }
  );
});

describe('InspirationService.list', () => {
  it('maps every row and starts at the first page', async () => {
    const { service, repository } = setup();
    repository.list.mockResolvedValue({ pages: 2, results: [row()] });

    const page = await service.list('org', {
      unused: true,
      platform: 'youtube',
    });

    expect(repository.list).toHaveBeenCalledWith(
      'org',
      { unused: true, platform: 'youtube' },
      1
    );
    expect(page.pages).toBe(2);
    expect(page.results[0]).toMatchObject({ id: 'i1', platform: 'youtube' });
    expect(page.results[0]).not.toHaveProperty('deletedAt');
  });
});
