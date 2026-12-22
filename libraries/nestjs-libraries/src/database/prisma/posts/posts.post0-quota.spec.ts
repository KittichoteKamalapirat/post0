import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { PostsService } from './posts.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';

describe('PostsService Post0 free quota', () => {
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
    // posts kept by the fake repository: one row per channel post. batchId is
    // the web save, or the Post0Batch id for a POST0 (iOS/MCP) post.
    const saved: Array<{
      id: string;
      batchId: string;
      post0?: boolean;
      date: Date;
      draft: boolean;
    }> = [];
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
    const access = new Post0AccessService(batches as any, {} as any, { stats: async () => ({ joined: 0, posted: 0, invitedAndPosted: false }) } as any);
    const pro = jest
      .spyOn(access, 'hasActivePro')
      .mockImplementation(hasActivePro);
    const service = Object.assign(Object.create(PostsService.prototype), {
      _post0Access: access,
      _post0Batches: batches,
      _integrationManager: { getSocialIntegration: () => ({}) },
      _postRepository: {
        getBatchIds: async () => [],
        saveTogether: (write: () => unknown) => write(),
        getPostById: async (id: string) => {
          const row = saved.find((item) => item.id === id);
          return (
            row && {
              id: row.id,
              image: JSON.stringify([{ path: 'clip.mp4' }]),
              batchId: row.post0 ? null : row.batchId,
              post0BatchId: row.post0 ? row.batchId : null,
              creationMethod: row.post0 ? 'POST0' : 'WEB',
              publishDate: row.date,
              state: row.draft ? 'DRAFT' : 'QUEUE',
              integration: { providerIdentifier: 'tiktok' },
            }
          );
        },
        changeDate: async (_org: string, id: string, date: string) => {
          saved.find((item) => item.id === id)!.date = new Date(date);
        },
        changeState: async (id: string, state: string) => {
          saved.find((item) => item.id === id)!.draft = state === 'DRAFT';
        },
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
          const id = `post-${saved.length + 1}`;
          saved.push({ id, batchId, date: new Date(date), draft: type === 'draft' });
          return { posts: [{ id, state: 'QUEUE' }] };
        },
      },
      detachStaleAnchors: async () => undefined,
      startWorkflow: jest.fn(async () => undefined),
    }) as PostsService;

    const save = (
      type: 'now' | 'schedule' | 'draft',
      channels = 1,
      date = '2026-12-20T10:00:00',
      image = [{ path: 'clip.mp4' }]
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
            value: [{ content: 'Hello', image }],
          })),
        } as any,
        'WEB',
        false,
        'user-1'
      );
    const post0Batch = (date = '2026-12-20T10:00:00') => {
      const id = `post-${saved.length + 1}`;
      saved.push({ id, batchId: `batch-${id}`, post0: true, date: new Date(date), draft: false });
      return id;
    };
    const lastId = () => saved[saved.length - 1].id;
    const move = (id: string, date: string) =>
      service.changeDate('org-1', id, date, 'schedule', false, 'user-1');
    const schedule = (id: string) =>
      service.changePostStatus('org-1', id, 'schedule');
    return { save, pro, batches, post0Batch, lastId, move, schedule, service };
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
    expect(pro).toHaveBeenCalledWith('org-1');
  });

  it('allows photos and text when all monthly video slots are used', async () => {
    const { save, pro } = setup();
    for (let i = 0; i < 5; i++) await save('now');
    await expect(save('now', 1, undefined, [{ path: 'photo.jpg' }])).resolves.toHaveLength(1);
    await expect(save('now', 1, undefined, [])).resolves.toHaveLength(1);
    expect(pro).not.toHaveBeenCalled();
  });

  it('does not count drafts', async () => {
    const { save } = setup();
    for (let i = 0; i < 6; i++) await save('draft');
    for (let i = 0; i < 5; i++) await save('now');
    expect(status(await save('now').catch((e) => e))).toBe(402);
  });

  it('uses the guarded workflow across surfaces including web saves and reschedules', async () => {
    const { save, move, lastId, service } = setup();
    await save('schedule');
    await move(lastId(), '2026-12-28T10:00:00Z');
    expect(service.startWorkflow).toHaveBeenCalledTimes(2);
    expect(service.startWorkflow).toHaveBeenNthCalledWith(
      1, 'tiktok', lastId(), 'org-1', 'QUEUE', 'post0WorkflowV113'
    );
    expect(service.startWorkflow).toHaveBeenNthCalledWith(
      2, 'tiktok', lastId(), 'org-1', 'QUEUE', 'post0WorkflowV113'
    );
    expect(service.workflowFor('MCP')).toBe('post0WorkflowV113');
    expect(service.workflowFor('AUTOPOST')).toBe('postWorkflowV112');
    expect(setup({ enabled: false }).service.workflowFor('WEB')).toBe('postWorkflowV112');
  });

  it('starts a new quota in the next UTC month', async () => {
    const { save } = setup();
    for (let i = 0; i < 5; i++) await save('now');
    await expect(save('schedule', 1, '2027-01-01T00:00:00Z')).resolves.toHaveLength(1);
  });

  it('lets another member of a Pro workspace post past the quota', async () => {
    const { save, pro } = setup({
      account: { payerUserId: 'payer-1' },
      hasActivePro: async (orgId) => orgId === 'org-1',
    });
    for (let i = 0; i < 8; i++) await save('now');
    expect(pro).toHaveBeenCalledWith('org-1');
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

  it('does not let a draft become a sixth video of the month by scheduling it', async () => {
    const { save, lastId, schedule } = setup();
    await save('draft');
    const draft = lastId();
    for (let i = 0; i < 5; i++) await save('schedule');
    expect(status(await schedule(draft).catch((e) => e))).toBe(402);
  });

  it('schedules a draft while the month has room', async () => {
    const { save, lastId, schedule } = setup();
    await save('draft');
    const draft = lastId();
    for (let i = 0; i < 4; i++) await save('schedule');
    await expect(schedule(draft)).resolves.toEqual({ id: draft, state: 'QUEUE' });
  });

  it('does not let a video move into a full month, but lets it move within its own', async () => {
    const { save, lastId, move } = setup();
    await save('schedule', 1, '2027-01-05T10:00:00');
    const january = lastId();
    for (let i = 0; i < 5; i++) await save('schedule');
    const december = lastId();
    expect(status(await move(january, '2026-12-22T10:00:00').catch((e) => e))).toBe(402);
    await expect(move(december, '2026-12-28T10:00:00')).resolves.toBeUndefined();
  });

  it('moves a draft into a full month without gating it', async () => {
    const { save, lastId, move } = setup();
    await save('draft', 1, '2027-01-05T10:00:00');
    const draft = lastId();
    for (let i = 0; i < 5; i++) await save('schedule');
    await expect(move(draft, '2026-12-22T10:00:00')).resolves.toBeUndefined();
  });

  it('lets a free user reschedule a Post0 batch within the quota, then requires Pro', async () => {
    const { save, post0Batch, move, schedule, pro } = setup({
      account: { payerUserId: 'payer-1' },
    });
    const own = post0Batch();
    for (let i = 0; i < 4; i++) await save('schedule');
    await expect(move(own, '2026-12-28T10:00:00')).resolves.toBeUndefined();
    await expect(schedule(own)).resolves.toEqual({ id: own, state: 'QUEUE' });
    expect(pro).not.toHaveBeenCalled();

    const other = post0Batch('2027-01-05T10:00:00');
    expect(status(await move(other, '2026-12-22T10:00:00').catch((e) => e))).toBe(402);
    expect(pro).toHaveBeenCalledWith('org-1');
  });

  it('lets any member of a Pro workspace move a batch into a full month', async () => {
    const { save, post0Batch, move } = setup({
      account: { payerUserId: 'payer-1' },
      hasActivePro: async (orgId) => orgId === 'org-1',
    });
    const batch = post0Batch('2027-01-05T10:00:00');
    for (let i = 0; i < 5; i++) await save('schedule');
    await expect(move(batch, '2026-12-22T10:00:00')).resolves.toBeUndefined();
  });

  it('does not gate rescheduling while Post0 is disabled', async () => {
    const { save, lastId, post0Batch, move, schedule, batches } = setup({
      enabled: false,
    });
    const batch = post0Batch('2027-01-05T10:00:00');
    await save('draft');
    const draft = lastId();
    for (let i = 0; i < 6; i++) await save('schedule');
    await expect(move(batch, '2026-12-22T10:00:00')).resolves.toBeUndefined();
    await expect(schedule(draft)).resolves.toEqual({ id: draft, state: 'QUEUE' });
    expect(batches.countVideos).not.toHaveBeenCalled();
  });
});
