import { Global, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { TemporalService } from 'nestjs-temporal-core';
import { LaunchpadService } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.service';
import { ListenerService } from '@post0/nestjs-libraries/database/prisma/listeners/listener.service';
import { MilestonesService } from '@post0/nestjs-libraries/database/prisma/milestones/milestones.service';
import { WeeklyResultService } from '@post0/nestjs-libraries/database/prisma/weekly-result/weekly-result.service';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';

@Injectable()
export class InfiniteWorkflowRegister implements OnModuleInit {
  constructor(private _temporalService: TemporalService) {}

  async onModuleInit(): Promise<void> {
    if (!!process.env.RUN_CRON) {
      try {
        await this._temporalService.client
          ?.getRawClient()
          ?.workflow?.start('missingPostWorkflow', {
            workflowId: 'missing-post-workflow',
            taskQueue: 'main',
          });
      } catch (err) {}

      try {
        await this._temporalService.client
          ?.getRawClient()
          ?.workflow?.start('channelInformationWorkflow', {
            workflowId: 'channel-information-workflow',
            taskQueue: 'main',
          });
      } catch (err) {}

      if (ListenerService.enabled()) {
        try {
          await this._temporalService.client
            ?.getRawClient()
            ?.workflow?.start('listeningSweepWorkflow', {
              workflowId: 'listening-sweep-workflow',
              taskQueue: 'main',
            });
        } catch (err) {}
      }

      if (SeoService.enabled()) {
        try {
          await this._temporalService.client
            ?.getRawClient()
            ?.workflow?.start('seoSweepWorkflow', {
              workflowId: 'seo-sweep-workflow',
              taskQueue: 'main',
            });
        } catch (err) {}
      }

      if (MilestonesService.enabled()) {
        try {
          await this._temporalService.client
            ?.getRawClient()
            ?.workflow?.start('milestonesSweepWorkflow', {
              workflowId: 'milestones-sweep-workflow',
              taskQueue: 'main',
            });
        } catch (err) {}
      }

      if (WeeklyResultService.enabled()) {
        try {
          await this._temporalService.client
            ?.getRawClient()
            ?.workflow?.start('weeklyResultSweepWorkflow', {
              workflowId: 'weekly-result-sweep-workflow',
              taskQueue: 'main',
            });
        } catch (err) {}
      }

      if (LaunchpadService.enabled()) {
        try {
          await this._temporalService.client
            ?.getRawClient()
            ?.workflow?.start('launchpadSweepWorkflow', {
              workflowId: 'launchpad-sweep-workflow',
              taskQueue: 'main',
            });
        } catch (err) {}
      }
    }
  }
}

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [InfiniteWorkflowRegister],
  get exports() {
    return this.providers;
  },
})
export class InfiniteWorkflowRegisterModule {}
