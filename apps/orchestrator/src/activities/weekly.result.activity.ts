import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { WeeklyResultService } from '@post0/nestjs-libraries/database/prisma/weekly-result/weekly-result.service';

@Injectable()
@Activity()
export class WeeklyResultActivity {
  constructor(private _weeklyResultService: WeeklyResultService) {}

  @ActivityMethod()
  async sendWeeklyResults() {
    return this._weeklyResultService.sendDueResults();
  }
}
