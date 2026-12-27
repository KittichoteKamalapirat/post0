import { continueAsNew, proxyActivities, sleep } from '@temporalio/workflow';
import { SeoActivity } from '@post0/orchestrator/activities/seo.activity';

// Each is safe to run again: a run is only started while its tracker is still
// due, and a finished check is not collected twice
const { collectSeoRuns, startDueSeoRuns } = proxyActivities<SeoActivity>({
  startToCloseTimeout: '15 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// One for the whole install. It only asks what is due and what is running, so
// stopping a weekly check leaves no workflow to stop.
export async function seoSweepWorkflow() {
  try {
    await collectSeoRuns();
  } catch (err) {}
  try {
    await startDueSeoRuns();
  } catch (err) {}
  await sleep('15 minutes');

  // A new run per cycle keeps the history small
  return await continueAsNew<typeof seoSweepWorkflow>();
}
