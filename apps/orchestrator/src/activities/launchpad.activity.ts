import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { LaunchpadService } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.service';

@Injectable()
@Activity()
export class LaunchpadActivity {
  constructor(private _launchpadService: LaunchpadService) {}

  @ActivityMethod()
  async sendLaunchpadEmails() {
    await this._launchpadService.sendLiveEmails();
    await this._launchpadService.sendResultEmails();
  }
}
