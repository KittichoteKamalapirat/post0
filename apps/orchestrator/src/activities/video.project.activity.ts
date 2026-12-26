import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { withHeartbeat } from '@post0/nestjs-libraries/temporal/temporal.heartbeat';
import { VideoProjectService } from '@post0/nestjs-libraries/database/prisma/video-projects/video-project.service';

@Injectable()
@Activity()
export class VideoProjectActivity {
  constructor(private _videoProjectService: VideoProjectService) {}

  @ActivityMethod()
  async renderVideoProject({ projectId }: { projectId: string }) {
    return withHeartbeat(() =>
      this._videoProjectService.renderVideo(projectId)
    );
  }

  // "customer" says the error was written for the customer to read
  @ActivityMethod()
  async failVideoProject({
    projectId,
    error,
    customer,
  }: {
    projectId: string;
    error: string;
    customer?: boolean;
  }) {
    return this._videoProjectService.failVideo(projectId, error, customer);
  }
}
