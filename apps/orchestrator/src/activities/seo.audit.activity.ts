import { Injectable } from '@nestjs/common';
import { Context } from '@temporalio/activity';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { SeoAuditService } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service';
import { withHeartbeat } from '@post0/nestjs-libraries/temporal/temporal.heartbeat';

// An activity on main can never change its parameters, so each takes one object
// of ids: what an audit has read is on its rows
@Injectable()
@Activity()
export class SeoAuditActivity {
  constructor(private _seoAuditService: SeoAuditService) {}

  @ActivityMethod()
  async runSiteAudit({
    organizationId,
    auditId,
  }: {
    organizationId: string;
    auditId: string;
  }) {
    // aborted when the server gave up on this try, or the worker is stopping
    const { cancellationSignal } = Context.current();
    await withHeartbeat(() =>
      this._seoAuditService.run(organizationId, auditId, cancellationSignal)
    );
    // a cancelled try must not count as done, so that it is tried again
    cancellationSignal.throwIfAborted();
  }

  @ActivityMethod()
  async failSiteAudit({
    organizationId,
    auditId,
  }: {
    organizationId: string;
    auditId: string;
  }) {
    return this._seoAuditService.fail(organizationId, auditId);
  }
}
