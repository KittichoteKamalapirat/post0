import {
  CancellationScope,
  continueAsNew,
  proxyActivities,
  sleep,
} from '@temporalio/workflow';
import { ListeningActivity } from '@post0/orchestrator/activities/listening.activity';

// Longer than every timeout inside a run added up (searches 75s, 8 scorings of
// 60s), so an attempt is never still scoring when its retry starts
const { startDueListeners, runListener } = proxyActivities<ListeningActivity>({
  startToCloseTimeout: '15 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// Closing a run is one idempotent write: ride out an outage of a few minutes
const { failListenerRun } = proxyActivities<ListeningActivity>({
  startToCloseTimeout: '2 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 10,
    backoffCoefficient: 2,
    initialInterval: '10 seconds',
    maximumInterval: '2 minutes',
  },
});

export async function listenerRunWorkflow({ runId }: { runId: string }) {
  try {
    await runListener({ runId });
  } catch (err) {
    // a cancelled run still has to be closed
    await CancellationScope.nonCancellable(() => failListenerRun({ runId }));
  }
}

// One for the whole install. It only asks which listeners are due, so pausing
// or deleting a listener leaves no workflow to stop.
export async function listeningSweepWorkflow() {
  try {
    await startDueListeners();
  } catch (err) {}
  await sleep('15 minutes');

  // A new run per cycle keeps the history small
  return await continueAsNew<typeof listeningSweepWorkflow>();
}
