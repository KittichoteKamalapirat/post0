import { UsersController } from './users.controller';

// the self response is where the signed in app learns whether it has SEO
describe('whether the current workspace has SEO', () => {
  const nothing = null as never;
  const controller = new UsersController(
    { enabled: () => false } as never,
    nothing,
    nothing,
    nothing,
    nothing,
    nothing,
    nothing,
    nothing
  );
  const self = (workspace: string) =>
    controller.getSelf(
      { id: 'user-1' } as never,
      { id: workspace, users: [{ role: 'ADMIN' }] } as never,
      { cookies: {}, headers: {} } as never
    ) as Promise<Record<string, unknown>>;
  const env = { ...process.env };

  beforeEach(() => {
    delete process.env.POST0_SEO_ENABLED;
    delete process.env.POST0_SEO_ORGS;
  });
  afterAll(() => {
    process.env = env;
  });

  it.each([
    // switch, list, what the listed and another workspace are told
    [undefined, undefined, false, false],
    [undefined, 'ours', false, false],
    ['true', undefined, true, true],
    ['true', 'ours,also-ours', true, false],
    ['true', '', false, false],
    ['true', ' , ', false, false],
    ['true', '""', false, false],
  ])(
    'with the switch %p and the list %p',
    async (enabled, list, ours, theirs) => {
      if (enabled) {
        process.env.POST0_SEO_ENABLED = enabled;
      }
      if (list !== undefined) {
        process.env.POST0_SEO_ORGS = list;
      }

      await expect(self('ours')).resolves.toMatchObject({ seoEnabled: ours });
      await expect(self('theirs')).resolves.toMatchObject({
        seoEnabled: theirs,
      });
      // what the site asks before it serves the page, the answer and no more
      expect(controller.getSeo({ id: 'ours' } as never)).toEqual({
        seoEnabled: ours,
      });
      expect(controller.getSeo({ id: 'theirs' } as never)).toEqual({
        seoEnabled: theirs,
      });
    }
  );

  it('never tells anyone which workspaces are on the list', async () => {
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.POST0_SEO_ORGS = 'ours,also-ours';

    expect(JSON.stringify(await self('theirs'))).not.toContain('ours');
  });
});
