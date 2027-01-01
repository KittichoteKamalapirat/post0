import { continueAsNew, proxyActivities, sleep } from '@temporalio/workflow';
import { WeeklyResultActivity } from '@post0/orchestrator/activities/weekly.result.activity';

// Safe to run again: a workspace is claimed for the week before its email goes
const { sendWeeklyResults } = proxyActivities<WeeklyResultActivity>({
  startToCloseTimeout: '30 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// One for the whole install. Each hour it writes to the workspaces where it is
// Monday morning
export async function weeklyResultSweepWorkflow() {
  try {
    await sendWeeklyResults();
  } catch (err) {}
  await sleep('1 hour');

  // A new run per cycle keeps the history small
  return await continueAsNew<typeof weeklyResultSweepWorkflow>();
}
