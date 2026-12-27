import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { SeoTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service';

// An activity on main can never change its parameters, so these take none: what
// is due or running is on the rows
@Injectable()
@Activity()
export class SeoActivity {
  constructor(private _seoTrackerService: SeoTrackerService) {}

  @ActivityMethod()
  async collectSeoRuns() {
    return this._seoTrackerService.collectRuns();
  }

  @ActivityMethod()
  async startDueSeoRuns() {
    return this._seoTrackerService.startDueRuns();
  }
}
