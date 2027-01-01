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

// the weekly email switch is the person's own, and the emails come from any of
// their workspaces, so the settings page is told about all of them at once
describe('whether any of the workspaces of a person has SEO', () => {
  const nothing = null as never;
  const saved = { sendSuccessEmails: true, sendWeeklyScoreEmails: true };
  const member = (id: string, disabled = false) => ({
    id,
    users: [{ disabled }],
  });
  const settings = (...orgs: ReturnType<typeof member>[]) =>
    new UsersController(
      nothing,
      nothing,
      nothing,
      nothing,
      {
        getOrgsByUserId: async (user: string) =>
          user === 'user-1' ? orgs : [],
      } as never,
      { getEmailNotifications: async () => saved } as never,
      nothing,
      nothing
    ).getEmailNotifications({ id: 'user-1' } as never);
  const env = { ...process.env };

  beforeEach(() => {
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.POST0_SEO_ORGS = 'ours';
  });
  afterAll(() => {
    process.env = env;
  });

  it.each([
    [
      'is in a listed one among others',
      true,
      [member('theirs'), member('ours')],
    ],
    ['is in no listed one', false, [member('theirs')]],
    [
      'can no longer open the listed one',
      false,
      [member('theirs'), member('ours', true)],
    ],
  ])('when the person %s', async (_case, seoInAnyWorkspace, orgs) => {
    // the saved settings and the one answer, never an id
    await expect(settings(...orgs)).resolves.toEqual({
      ...saved,
      seoInAnyWorkspace,
      milestonesEnabled: false,
      weeklyResultEnabled: false,
    });
  });

  it('is so for everyone while there is no list', async () => {
    delete process.env.POST0_SEO_ORGS;

    await expect(settings(member('theirs'))).resolves.toEqual({
      ...saved,
      seoInAnyWorkspace: true,
      milestonesEnabled: false,
      weeklyResultEnabled: false,
    });
  });

  it('is so for nobody while SEO is switched off', async () => {
    process.env.POST0_SEO_ENABLED = 'false';

    await expect(settings(member('ours'))).resolves.toEqual({
      ...saved,
      seoInAnyWorkspace: false,
      milestonesEnabled: false,
      weeklyResultEnabled: false,
    });
  });
});
