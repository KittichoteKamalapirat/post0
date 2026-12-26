import {
  ActivityFailure,
  ApplicationFailure,
  CancellationScope,
  proxyActivities,
} from '@temporalio/workflow';
import { VideoProjectActivity } from '@post0/orchestrator/activities/video.project.activity';

// Videos are rendered one at a time in the worker, so the timeout also covers
// the wait behind other videos
const { renderVideoProject } = proxyActivities<VideoProjectActivity>({
  startToCloseTimeout: '15 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 2,
    backoffCoefficient: 1,
    initialInterval: '10 seconds',
  },
});

const { failVideoProject } = proxyActivities<VideoProjectActivity>({
  startToCloseTimeout: '2 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 10,
    backoffCoefficient: 2,
    initialInterval: '10 seconds',
    maximumInterval: '2 minutes',
  },
});

export async function makeVideoWorkflow({ projectId }: { projectId: string }) {
  try {
    await renderVideoProject({ projectId });
  } catch (err: any) {
    // the workflow only sees the wrapper, the reason is its cause; only a
    // "recording" failure was written for the customer
    const cause = err instanceof ActivityFailure ? err.cause : err;
    await CancellationScope.nonCancellable(() =>
      failVideoProject({
        projectId,
        error: cause?.message || 'The video could not be made',
        customer:
          cause instanceof ApplicationFailure && cause.type === 'recording',
      })
    );
  }
}
