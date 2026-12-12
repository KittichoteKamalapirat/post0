import { PostsService } from './posts.service';

describe('PostsService.checkBatchAnalytics', () => {
  const setup = (post: Record<string, unknown> | null, siblings: Record<string, unknown>[]) => {
    const service = Object.create(PostsService.prototype) as PostsService;
    const repository = {
      getPostById: jest.fn().mockResolvedValue(post),
      getPostsByBatch: jest.fn().mockResolvedValue(siblings),
    };
    Object.assign(service, { _postRepository: repository });
    const checkPostAnalytics = jest
      .spyOn(service, 'checkPostAnalytics')
      .mockImplementation(async (_org, postId) =>
        postId === 'yt-post'
          ? { missing: true }
          : [{ label: 'Views', data: [{ total: 5, date: '2026-12-10' }], percentageChange: 0 }]
      );
    return { service, repository, checkPostAnalytics };
  };

  it('returns this post and the root post of every other channel in its batch', async () => {
    const { service, repository, checkPostAnalytics } = setup(
      { id: 'ig-post', integrationId: 'ig', batchId: 'batch-1', group: 'g-ig', deletedAt: null },
      [
        { id: 'tt-post', integrationId: 'tt', parentPostId: null },
        { id: 'tt-comment', integrationId: 'tt', parentPostId: 'tt-post' },
        { id: 'yt-post', integrationId: 'yt', parentPostId: null },
      ]
    );

    const result = await service.checkBatchAnalytics('org-1', 'ig-post', 7);

    expect(repository.getPostsByBatch).toHaveBeenCalledWith('org-1', 'batch-1', 'g-ig');
    expect(checkPostAnalytics).toHaveBeenCalledTimes(3);
    expect(result.map((item) => item.integrationId)).toEqual(['ig', 'tt', 'yt']);
    expect(result[0].analytics).toHaveLength(1);
    // a post whose release is missing shows no numbers instead of failing
    expect(result[2].analytics).toEqual([]);
  });

  it('returns nothing for a post outside the organization', async () => {
    const { service, checkPostAnalytics } = setup(null, []);
    expect(await service.checkBatchAnalytics('org-1', 'other', 7)).toEqual([]);
    expect(checkPostAnalytics).not.toHaveBeenCalled();
  });
});
