import { Module } from '@nestjs/common';
import { PostActivity } from '@post0/orchestrator/activities/post.activity';
import { getTemporalModule } from '@post0/nestjs-libraries/temporal/temporal.module';
import { DatabaseModule } from '@post0/nestjs-libraries/database/prisma/database.module';
import { AutopostActivity } from '@post0/orchestrator/activities/autopost.activity';
import { EmailActivity } from '@post0/orchestrator/activities/email.activity';
import { IntegrationsActivity } from '@post0/orchestrator/activities/integrations.activity';
import { VideoActivity } from '@post0/orchestrator/activities/video.activity';
import { MediaActivity } from '@post0/orchestrator/activities/media.activity';
import { ClippingActivity } from '@post0/orchestrator/activities/clipping.activity';
import { VideoProjectActivity } from '@post0/orchestrator/activities/video.project.activity';
import { VideoModule } from '@post0/nestjs-libraries/videos/video.module';
import { HealthController } from '@post0/orchestrator/health.controller';
import { ListeningActivity } from '@post0/orchestrator/activities/listening.activity';
import { SeoActivity } from '@post0/orchestrator/activities/seo.activity';
import { SeoAuditActivity } from '@post0/orchestrator/activities/seo.audit.activity';
import { LaunchpadActivity } from '@post0/orchestrator/activities/launchpad.activity';
import { MilestonesActivity } from '@post0/orchestrator/activities/milestones.activity';
import { WeeklyResultActivity } from '@post0/orchestrator/activities/weekly.result.activity';

const activities = [
  PostActivity,
  AutopostActivity,
  EmailActivity,
  IntegrationsActivity,
  VideoActivity,
  MediaActivity,
  ClippingActivity,
  VideoProjectActivity,
  ListeningActivity,
  SeoActivity,
  SeoAuditActivity,
  MilestonesActivity,
  WeeklyResultActivity,
  LaunchpadActivity,
];
@Module({
  imports: [
    DatabaseModule,
    VideoModule,
    getTemporalModule(true, require.resolve('./workflows'), activities),
  ],
  controllers: [HealthController],
  providers: [...activities],
  get exports() {
    return [...this.providers, ...this.imports];
  },
})
export class AppModule {}
