import { GithubProvider } from './github.provider';

describe('GithubProvider', () => {
  const mockGithub = (emails: unknown[]) =>
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(
        async (url) =>
          new Response(
            JSON.stringify(
              String(url).endsWith('/user/emails') ? emails : { id: 42 }
            ),
            { status: 200 }
          )
      );

  afterEach(() => jest.restoreAllMocks());

  it('uses the primary verified email, not the first one listed', async () => {
    mockGithub([
      { email: 'victim@example.com', primary: false, verified: false },
      { email: 'other@example.com', primary: false, verified: true },
      { email: 'me@example.com', primary: true, verified: true },
    ]);
    const user = await new GithubProvider().getUser('token');
    expect(user).toMatchObject({
      subject: '42',
      email: { address: 'me@example.com', authority: 'non-authoritative' },
    });
  });

  it('leaves the email out when GitHub has verified none', async () => {
    mockGithub([
      { email: 'victim@example.com', primary: true, verified: false },
    ]);
    const user = await new GithubProvider().getUser('token');
    expect(user).toMatchObject({ subject: '42', email: undefined });
  });
});
