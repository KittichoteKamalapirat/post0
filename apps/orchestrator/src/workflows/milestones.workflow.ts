import { continueAsNew, proxyActivities, sleep } from '@temporalio/workflow';
import { MilestonesActivity } from '@post0/orchestrator/activities/milestones.activity';

// Safe to run again: a channel is only checked while its day is still due, and
// a mark a post passed is only claimed once
const { checkMilestones } = proxyActivities<MilestonesActivity>({
  startToCloseTimeout: '30 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// One for the whole install. Each hour it checks the channels where it is
// morning
export async function milestonesSweepWorkflow() {
  try {
    await checkMilestones();
  } catch (err) {}
  await sleep('1 hour');

  // A new run per cycle keeps the history small
  return await continueAsNew<typeof milestonesSweepWorkflow>();
}
