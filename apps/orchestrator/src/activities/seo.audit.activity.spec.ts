import 'reflect-metadata';
import { SeoAuditActivity } from './seo.audit.activity';

const mockAttempt = new AbortController();
jest.mock('@temporalio/activity', () => ({
  Context: {
    current: () => ({
      cancellationSignal: mockAttempt.signal,
      heartbeat: () => undefined,
      info: {},
    }),
  },
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service',
  () => ({ SeoAuditService: class {} })
);

describe('SeoAuditActivity', () => {
  it('gives the crawl the signal of the attempt, and fails a cancelled one', async () => {
    const run = jest.fn(async () => mockAttempt.abort(new Error('lost')));
    const activity = new SeoAuditActivity({ run } as never);

    // not a success: the server must try again
    await expect(
      activity.runSiteAudit({ organizationId: 'org', auditId: 'a' })
    ).rejects.toThrow('lost');
    expect(run).toHaveBeenCalledWith('org', 'a', mockAttempt.signal);
  });
});
