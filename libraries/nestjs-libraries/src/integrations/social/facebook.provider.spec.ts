import { FacebookProvider } from './facebook.provider';

describe('Facebook published post readback', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads a published Page feed post with the Page token', async () => {
    const request = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: '123_456',
          message: 'Airlent update',
          permalink_url: 'https://www.facebook.com/123/posts/456',
          created_time: '2026-11-06T10:00:00+0000',
        }),
        { status: 200 }
      )
    );

    await expect(
      new FacebookProvider().readPublishedPost('page-token', '123_456')
    ).resolves.toEqual({
      message: 'Airlent update',
      permalinkUrl: 'https://www.facebook.com/123/posts/456',
      publishedAt: '2026-11-06T10:00:00+0000',
    });

    expect(request).toHaveBeenCalledWith(
      expect.stringContaining('/123_456?fields='),
      expect.objectContaining({
        headers: { Authorization: 'Bearer page-token' },
        signal: expect.any(AbortSignal),
      })
    );
    expect(request.mock.calls[0][0]).not.toContain('page-token');
  });

  it('rejects a readback for a different post', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ id: 'another_post' }), { status: 200 })
      );

    await expect(
      new FacebookProvider().readPublishedPost('page-token', '123_456')
    ).rejects.toThrow('Facebook returned a different post');
  });

  it('rejects a Graph error rather than treating it as verified', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Unavailable' } }), {
        status: 400,
      })
    );

    await expect(
      new FacebookProvider().readPublishedPost('page-token', '123_456')
    ).rejects.toThrow();
  });
});
