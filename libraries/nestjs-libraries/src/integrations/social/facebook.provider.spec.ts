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

describe('Facebook Page picker', () => {
  afterEach(() => jest.restoreAllMocks());

  const json = (body: unknown) =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

  // Two Pages through a personal role, three ticked Pages only reachable
  // through a business portfolio (left out of /me/accounts)
  const graph = (url: string) => {
    if (url.includes('/me/accounts')) {
      return json({
        data: [
          { id: '1', name: 'Airlent', access_token: 'tok-1' },
          { id: '2', name: 'Rock For Rent', access_token: 'tok-2' },
        ],
      });
    }
    if (url.includes('/debug_token')) {
      return json({
        data: {
          granular_scopes: [
            { scope: 'pages_show_list', target_ids: ['1', '2', '3', '4'] },
            { scope: 'pages_manage_posts', target_ids: ['1', '2', '3', '5'] },
          ],
        },
      });
    }
    if (url.includes('/3?')) {
      return json({ id: '3', name: 'Cookknow', access_token: 'tok-3' });
    }
    if (url.includes('/4?')) {
      return json({ id: '4', name: 'Horm Chocolate' });
    }
    if (url.includes('/5?')) {
      return json({ error: { message: 'Unsupported get request' } });
    }
    throw new Error(`unexpected ${url}`);
  };

  it('offers every ticked Page and keeps page tokens on the server', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation((url) => graph(String(url)));

    const pages = await new FacebookProvider().pages('user-token');

    expect(pages.map((p: any) => p.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(JSON.stringify(pages)).not.toContain('tok-');
    expect(pages.find((p: any) => p.id === '3').unavailable).toBeUndefined();
    expect(pages.find((p: any) => p.id === '4').unavailable).toBeTruthy();
    expect(pages.find((p: any) => p.id === '5').unavailable).toBeTruthy();
  });

  it('saves a business-portfolio Page with its own page token', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation((url) => graph(String(url)));

    await expect(
      new FacebookProvider().fetchPageInformation('user-token', { page: '3' })
    ).resolves.toMatchObject({ id: '3', access_token: 'tok-3' });
  });

  it('explains a ticked Page that came back without a page token', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation((url) => graph(String(url)));

    await expect(
      new FacebookProvider().fetchPageInformation('user-token', { page: '4' })
    ).rejects.toThrow('no permission to manage this page');
  });
});
