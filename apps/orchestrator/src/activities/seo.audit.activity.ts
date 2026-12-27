import { Injectable } from '@nestjs/common';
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
    return withHeartbeat(() =>
      this._seoAuditService.run(organizationId, auditId)
    );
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
