import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { MilestonesService } from '@post0/nestjs-libraries/database/prisma/milestones/milestones.service';

@Injectable()
@Activity()
export class MilestonesActivity {
  constructor(private _milestonesService: MilestonesService) {}

  @ActivityMethod()
  async checkMilestones() {
    return this._milestonesService.checkDueChannels();
  }
}
