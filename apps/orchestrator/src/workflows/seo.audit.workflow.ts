import { CancellationScope, proxyActivities } from '@temporalio/workflow';
import { SeoAuditActivity } from '@post0/orchestrator/activities/seo.audit.activity';

// A run reads for at most 4 minutes after robots.txt, and keeps each page as it
// goes, so a retry carries on from there. The heartbeat finds a dead worker in
// a minute rather than at the end of the timeout
const { runSiteAudit } = proxyActivities<SeoAuditActivity>({
  startToCloseTimeout: '10 minute',
  heartbeatTimeout: '1 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '30 seconds',
  },
});

// Closing an audit is one idempotent write: ride out an outage of a few minutes
const { failSiteAudit } = proxyActivities<SeoAuditActivity>({
  startToCloseTimeout: '2 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 10,
    backoffCoefficient: 2,
    initialInterval: '10 seconds',
    maximumInterval: '2 minutes',
  },
});

export async function seoSiteAuditWorkflow(audit: {
  organizationId: string;
  auditId: string;
}) {
  try {
    await runSiteAudit(audit);
  } catch (err) {
    // a cancelled run still has to be closed
    await CancellationScope.nonCancellable(() => failSiteAudit(audit));
  }
}
