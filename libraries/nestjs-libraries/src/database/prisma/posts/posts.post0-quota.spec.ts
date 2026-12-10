import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { PostsService } from './posts.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';

describe('PostsService.createPost Post0 free quota', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  const setup = ({
    enabled = true,
    account = null as null | { payerUserId: string },
    hasActivePro = async (_userId: string) => false,
  } = {}) => {
    process.env.POST0_ENABLED = enabled ? 'true' : 'false';
    // web saves kept by the fake repository: one row per channel post
    const saved: Array<{ batchId: string; date: Date; draft: boolean }> = [];
    const batches = {
      getAccount: jest.fn(async () => account),
      getPostContext: jest.fn(async () => undefined),
      countVideos: jest.fn(
        async (_org: string, date: Date, exclude: string[]) =>
          new Set(
            saved
              .filter(
                (row) =>
                  !row.draft &&
                  !exclude.includes(row.batchId) &&
                  row.date.toISOString().slice(0, 7) ===
                    date.toISOString().slice(0, 7)
              )
              .map((row) => row.batchId)
          ).size
      ),
    };
    const access = new Post0AccessService(batches as any);
    const pro = jest
      .spyOn(access, 'hasActivePro')
      .mockImplementation(hasActivePro);
    const service = Object.assign(Object.create(PostsService.prototype), {
      _post0Access: access,
      _post0Batches: batches,
      _integrationManager: { getSocialIntegration: () => ({}) },
      _postRepository: {
        getBatchIds: async () => [],
        getPostById: async () => null,
        createOrUpdatePost: async (
          type: string,
          _org: string,
          date: string,
          _post: unknown,
          _tags: unknown,
          _method: unknown,
          _inter: unknown,
          _keepGroup: unknown,
          batchId: string
        ) => {
          saved.push({ batchId, date: new Date(date), draft: type === 'draft' });
          return { posts: [{ id: `post-${saved.length}`, state: 'QUEUE' }] };
        },
      },
      detachStaleAnchors: async () => undefined,
      startWorkflow: async () => undefined,
    }) as PostsService;

    const save = (
      type: 'now' | 'schedule' | 'draft',
      channels = 1,
      date = '2026-12-20T10:00:00'
    ) =>
      service.createPost(
        'org-1',
        {
          type,
          date,
          shortLink: false,
          tags: [],
          posts: Array.from({ length: channels }, (_, index) => ({
            integration: { id: `channel-${index}` },
            settings: { __type: 'tiktok' },
            value: [{ content: 'Hello', image: [] }],
          })),
        } as any,
        'WEB',
        false,
        'user-1'
      );
    return { save, pro, batches };
  };

  const status = (error: unknown) =>
    error instanceof HttpException ? error.getStatus() : error;

  beforeAll(() => {
    jest.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z') });
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it('lets a free workspace post five videos a month, now or scheduled, then requires Pro', async () => {
    const { save, pro } = setup();
    await save('now', 3);
    await save('schedule');
    await save('now');
    await save('schedule', 2);
    await save('now');

    expect(status(await save('now').catch((e) => e))).toBe(402);
    expect(status(await save('schedule').catch((e) => e))).toBe(402);
    expect(pro).toHaveBeenCalledWith('user-1');
  });

  it('does not count drafts', async () => {
    const { save } = setup();
    for (let i = 0; i < 6; i++) await save('draft');
    for (let i = 0; i < 5; i++) await save('now');
    expect(status(await save('now').catch((e) => e))).toBe(402);
  });

  it('starts a new quota in the next UTC month', async () => {
    const { save } = setup();
    for (let i = 0; i < 5; i++) await save('now');
    await expect(save('schedule', 1, '2027-01-01T00:00:00')).resolves.toHaveLength(1);
  });

  it('lets the payer with Pro post past the quota', async () => {
    const { save, pro } = setup({
      account: { payerUserId: 'payer-1' },
      hasActivePro: async (userId) => userId === 'payer-1',
    });
    for (let i = 0; i < 8; i++) await save('now');
    expect(pro).toHaveBeenCalledWith('payer-1');
  });

  it('only needs RevenueCat once the quota is used', async () => {
    const { save, pro } = setup({
      hasActivePro: async () => {
        throw new ServiceUnavailableException();
      },
    });
    for (let i = 0; i < 5; i++) await save('now');
    expect(pro).not.toHaveBeenCalled();
    await expect(save('now')).rejects.toBeInstanceOf(
      ServiceUnavailableException
    );
  });

  it('does not gate anything while Post0 is disabled', async () => {
    const { save, batches } = setup({ enabled: false });
    for (let i = 0; i < 7; i++) await save('now');
    expect(batches.countVideos).not.toHaveBeenCalled();
  });
});
