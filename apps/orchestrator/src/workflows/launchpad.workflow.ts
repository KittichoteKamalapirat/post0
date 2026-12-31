import { continueAsNew, proxyActivities, sleep } from '@temporalio/workflow';
import { LaunchpadActivity } from '@post0/orchestrator/activities/launchpad.activity';

// Safe to run again: each maker is only told once
const { sendLaunchpadEmails } = proxyActivities<LaunchpadActivity>({
  startToCloseTimeout: '10 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// One for the whole install. Each hour it tells the makers whose product went
// live on the launch site
export async function launchpadSweepWorkflow() {
  try {
    await sendLaunchpadEmails();
  } catch (err) {}
  await sleep('1 hour');

  // A new run per cycle keeps the history small
  return await continueAsNew<typeof launchpadSweepWorkflow>();
}
