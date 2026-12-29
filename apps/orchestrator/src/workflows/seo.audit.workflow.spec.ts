import { getTemporalModule } from '@post0/nestjs-libraries/temporal/temporal.module';
import './seo.audit.workflow';

jest.mock('@temporalio/workflow', () => {
  const asked: unknown[] = [];
  return {
    asked,
    proxyActivities: (options: unknown) => {
      asked.push(options);
      return {};
    },
    CancellationScope: {},
  };
});
jest.mock('nestjs-temporal-core', () => ({
  TemporalModule: { register: (options: unknown) => options },
}));
jest.mock('@post0/nestjs-libraries/integrations/integration.manager', () => ({
  socialIntegrationList: [],
}));

type Worker = {
  taskQueue: string;
  workflowsPath?: string;
  workerOptions: { maxConcurrentActivityTaskExecutions: number };
};
const workers = () =>
  (getTemporalModule(true, 'workflows', []) as unknown as { workers: Worker[] })
    .workers;

describe('seoSiteAuditWorkflow', () => {
  // runSiteAudit is the first it asks for
  const crawl = () =>
    jest.requireMock<{
      asked: { taskQueue: string; scheduleToCloseTimeout?: string }[];
    }>('@temporalio/workflow').asked[0];

  it('reads websites on a queue of its own, two at a time', () => {
    expect(crawl().taskQueue).not.toBe('main');
    const worker = workers().find((p) => p.taskQueue === crawl().taskQueue);

    expect(worker?.workerOptions.maxConcurrentActivityTaskExecutions).toBe(2);
    // workflows stay on main
    expect(worker?.workflowsPath).toBeUndefined();
    // the wait for a turn has an end
    expect(crawl().scheduleToCloseTimeout).toBe('35 minute');
  });

  it('can be left off a server, as the other queues can', () => {
    process.env.EXCLUDE_QUEUE = crawl().taskQueue;

    expect(workers().map((p) => p.taskQueue)).not.toContain(crawl().taskQueue);
    delete process.env.EXCLUDE_QUEUE;
  });
});
