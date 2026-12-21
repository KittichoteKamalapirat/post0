import { PostsService } from './posts.service';
import { PostHogService } from '@post0/nestjs-libraries/posthog/posthog.service';

describe('PostsService publish analytics', () => {
  const env = process.env;
  let capture: jest.SpyInstance;

  const setup = (post: Record<string, unknown> | null) => {
    const service = Object.create(PostsService.prototype) as PostsService;
    const repository = {
      updatePost: jest.fn().mockResolvedValue({ id: 'post-1' }),
      changeState: jest.fn().mockResolvedValue({ id: 'post-1' }),
      getPublishAnalytics: jest.fn().mockResolvedValue(post),
    };
    Object.assign(service, { _postRepository: repository });
    return { service, repository };
  };

  const root = {
    parentPostId: null,
    organizationId: 'org-1',
    creationMethod: 'POST0',
    image: '[{"id":"m1","path":"https://media.post0.ai/a.mp4"}]',
    integration: { providerIdentifier: 'tiktok' },
    organization: { users: [{ userId: 'owner-1' }] },
  };

  // the capture runs after the call returns, without being awaited
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => {
    process.env = { ...env, POSTHOG_KEY: 'phc_test' };
    capture = jest
      .spyOn(PostHogService, 'capture')
      .mockResolvedValue(undefined);
  });

  afterEach(() => {
    process.env = env;
    capture.mockRestore();
  });

  it('counts a published post on the workspace owner', async () => {
    const { service, repository } = setup(root);

    await service.updatePost('post-1', 'release-1', 'https://tiktok.com/x');
    await settle();

    expect(repository.updatePost).toHaveBeenCalledWith(
      'post-1',
      'release-1',
      'https://tiktok.com/x'
    );
    expect(capture).toHaveBeenCalledWith('owner-1', 'post_published', {
      provider: 'tiktok',
      media_type: 'video',
      source: 'ios',
      organization_id: 'org-1',
    });
  });

  it('skips the comments of a thread', async () => {
    const { service } = setup({ ...root, parentPostId: 'post-0' });
    await service.updatePost('post-1', 'release-1', 'https://x.com/1');
    await settle();
    expect(capture).not.toHaveBeenCalled();
  });

  it('reports a failure with a short code, never the message', async () => {
    const { service } = setup({ ...root, creationMethod: 'WEB', image: '[]' });

    await service.changeState(
      'post-1',
      'ERROR',
      { cause: { type: 'bad_body', message: 'secret platform text' } },
      []
    );
    await service.changeState('post-1', 'ERROR', 'Caption is too long', []);
    await settle();

    expect(capture).toHaveBeenNthCalledWith(1, 'owner-1', 'post_failed', {
      error_kind: 'bad_body',
      provider: 'tiktok',
      media_type: 'text',
      source: 'web',
      organization_id: 'org-1',
    });
    expect(capture.mock.calls[1][2]).toMatchObject({ error_kind: 'rejected' });
  });

  it('ignores other states and runs that found nothing to publish', async () => {
    const { service, repository } = setup(root);

    await service.changeState('post-1', 'DRAFT');
    await service.changeState('post-1', 'ERROR', 'Already posted', []);
    await service.changeState('post-1', 'ERROR', 'No Post');
    await settle();

    expect(repository.changeState).toHaveBeenCalledTimes(3);
    expect(capture).not.toHaveBeenCalled();
  });

  it('never fails the activity when the lookup fails', async () => {
    const { service, repository } = setup(root);
    repository.getPublishAnalytics.mockRejectedValue(new Error('db down'));

    await expect(
      service.updatePost('post-1', 'release-1', 'https://x.com/1')
    ).resolves.toEqual({ id: 'post-1' });
    await settle();
    expect(capture).not.toHaveBeenCalled();
  });

  it('does not look anything up while PostHog is off', async () => {
    delete process.env.POSTHOG_KEY;
    const { service, repository } = setup(root);
    await service.updatePost('post-1', 'release-1', 'https://x.com/1');
    await settle();
    expect(repository.getPublishAnalytics).not.toHaveBeenCalled();
  });
});
