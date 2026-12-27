import { CancellationScope, proxyActivities } from '@temporalio/workflow';
import { SeoAuditActivity } from '@post0/orchestrator/activities/seo.audit.activity';
import { seoAuditQueue } from '@post0/nestjs-libraries/temporal/seo.audit.queue';

// A run reads for at most 4 minutes after robots.txt, and keeps each page as it
// goes, so a retry carries on from there. The heartbeat finds a dead worker in
// a minute rather than at the end of the timeout. scheduleToClose includes the
// wait behind other audits and ends before an audit counts as cut off
// (STILL_MINUTES in seo.audit.service.ts)
const { runSiteAudit } = proxyActivities<SeoAuditActivity>({
  startToCloseTimeout: '10 minute',
  scheduleToCloseTimeout: '35 minute',
  heartbeatTimeout: '1 minute',
  taskQueue: seoAuditQueue,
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
  } catch {
    // a cancelled run still has to be closed
    await CancellationScope.nonCancellable(() => failSiteAudit(audit));
  }
}
