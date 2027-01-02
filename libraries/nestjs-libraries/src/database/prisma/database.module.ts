import { WorkspaceRepository } from './organizations/workspace.repository';
import { Global, Module } from '@nestjs/common';
import {
  PrismaRepository,
  PrismaService,
  PrismaTransaction,
} from './prisma.service';
import { OrganizationRepository } from '@post0/nestjs-libraries/database/prisma/organizations/organization.repository';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { UsersService } from '@post0/nestjs-libraries/database/prisma/users/users.service';
import { UsersRepository } from '@post0/nestjs-libraries/database/prisma/users/users.repository';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { SubscriptionRepository } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.repository';
import { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { IntegrationRepository } from '@post0/nestjs-libraries/database/prisma/integrations/integration.repository';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { PostsRepository } from '@post0/nestjs-libraries/database/prisma/posts/posts.repository';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { MediaRepository } from '@post0/nestjs-libraries/database/prisma/media/media.repository';
import { NotificationsRepository } from '@post0/nestjs-libraries/database/prisma/notifications/notifications.repository';
import { EmailService } from '@post0/nestjs-libraries/services/email.service';
import { StripeService } from '@post0/nestjs-libraries/services/stripe.service';
import { PaymentService } from '@post0/nestjs-libraries/services/payment/payment.service';
import { PaymentProviderManager } from '@post0/nestjs-libraries/services/payment/payment.provider.manager';
import { RevenueCatProvider } from '@post0/nestjs-libraries/services/payment/providers/revenuecat.provider';
import { AttributionService } from '@post0/nestjs-libraries/services/attribution/attribution.service';
import { AttributionProviderManager } from '@post0/nestjs-libraries/services/attribution/attribution.provider.manager';
import { LeadJourneyProvider } from '@post0/nestjs-libraries/services/attribution/providers/leadjourney.provider';
import { ExtractContentService } from '@post0/nestjs-libraries/openai/extract.content.service';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { DeepgramService } from '@post0/nestjs-libraries/deepgram/deepgram.service';
import { ClippingService } from '@post0/nestjs-libraries/database/prisma/clipping/clipping.service';
import { ClippingRepository } from '@post0/nestjs-libraries/database/prisma/clipping/clipping.repository';
import { AgenciesService } from '@post0/nestjs-libraries/database/prisma/agencies/agencies.service';
import { AgenciesRepository } from '@post0/nestjs-libraries/database/prisma/agencies/agencies.repository';
import { TrackService } from '@post0/nestjs-libraries/track/track.service';
import { ShortLinkService } from '@post0/nestjs-libraries/short-linking/short.link.service';
import { WebhooksRepository } from '@post0/nestjs-libraries/database/prisma/webhooks/webhooks.repository';
import { WebhooksService } from '@post0/nestjs-libraries/database/prisma/webhooks/webhooks.service';
import { SignatureRepository } from '@post0/nestjs-libraries/database/prisma/signatures/signature.repository';
import { SignatureService } from '@post0/nestjs-libraries/database/prisma/signatures/signature.service';
import { VideoProjectRepository } from '@post0/nestjs-libraries/database/prisma/video-projects/video-project.repository';
import { VideoProjectService } from '@post0/nestjs-libraries/database/prisma/video-projects/video-project.service';
import { CommentsService } from '@post0/nestjs-libraries/database/prisma/comments/comments.service';
import { ToolsService } from '@post0/nestjs-libraries/database/prisma/tools/tools.service';
import { HookScoreRepository } from '@post0/nestjs-libraries/database/prisma/tools/hook.score.repository';
import { MilestonesService } from '@post0/nestjs-libraries/database/prisma/milestones/milestones.service';
import { WeeklyResultService } from '@post0/nestjs-libraries/database/prisma/weekly-result/weekly-result.service';
import { WeeklyResultRepository } from '@post0/nestjs-libraries/database/prisma/weekly-result/weekly-result.repository';
import { MilestonesRepository } from '@post0/nestjs-libraries/database/prisma/milestones/milestones.repository';
import { AppRecordingRenderer } from '@post0/nestjs-libraries/videos/app-recording/app.recording.renderer';
import { InspirationRepository } from '@post0/nestjs-libraries/database/prisma/inspirations/inspiration.repository';
import { InspirationService } from '@post0/nestjs-libraries/database/prisma/inspirations/inspiration.service';
import { AutopostRepository } from '@post0/nestjs-libraries/database/prisma/autopost/autopost.repository';
import { AutopostService } from '@post0/nestjs-libraries/database/prisma/autopost/autopost.service';
import { SetsService } from '@post0/nestjs-libraries/database/prisma/sets/sets.service';
import { SetsRepository } from '@post0/nestjs-libraries/database/prisma/sets/sets.repository';
import { ThirdPartyRepository } from '@post0/nestjs-libraries/database/prisma/third-party/third-party.repository';
import { ThirdPartyService } from '@post0/nestjs-libraries/database/prisma/third-party/third-party.service';
import { SecretRotationRepository } from '@post0/nestjs-libraries/database/prisma/secret-rotation/secret-rotation.repository';
import { SecretRotationService } from '@post0/nestjs-libraries/database/prisma/secret-rotation/secret-rotation.service';
import { VideoManager } from '@post0/nestjs-libraries/videos/video.manager';
import { FalService } from '@post0/nestjs-libraries/openai/fal.service';
import { RefreshIntegrationService } from '@post0/nestjs-libraries/integrations/refresh.integration.service';
import { OAuthRepository } from '@post0/nestjs-libraries/database/prisma/oauth/oauth.repository';
import { OAuthService } from '@post0/nestjs-libraries/database/prisma/oauth/oauth.service';
import { AnnouncementsRepository } from '@post0/nestjs-libraries/database/prisma/announcements/announcements.repository';
import { AnnouncementsService } from '@post0/nestjs-libraries/database/prisma/announcements/announcements.service';
import { ErrorsRepository } from '@post0/nestjs-libraries/database/prisma/errors/errors.repository';
import { ErrorsService } from '@post0/nestjs-libraries/database/prisma/errors/errors.service';
import { AuthIdentityRepository } from '@post0/nestjs-libraries/database/prisma/auth-identities/auth-identity.repository';
import { AuthIdentityService } from '@post0/nestjs-libraries/database/prisma/auth-identities/auth-identity.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { Post0BatchRepository } from '@post0/nestjs-libraries/database/prisma/post0/post0-batch.repository';
import { Post0ReferralRepository } from '@post0/nestjs-libraries/database/prisma/post0/post0-referral.repository';
import { SharedDraftService } from './post0/shared-draft.service';
import { SharedDraftRepository } from './post0/shared-draft.repository';
import { Post0BatchService } from '@post0/nestjs-libraries/database/prisma/post0/post0-batch.service';
import { AdminStatsRepository } from '@post0/nestjs-libraries/database/prisma/admin-stats/admin-stats.repository';
import { AdminStatsService } from '@post0/nestjs-libraries/database/prisma/admin-stats/admin-stats.service';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { AhrefsService } from '@post0/nestjs-libraries/ahrefs/ahrefs.service';
import { SeoStrengthRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.repository';
import { SeoStrengthService } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { SeoLookupService } from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import { SeoTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service';
import { SeoRankTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import { SeoSiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.site.service';
import { SeoAuditRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.repository';
import { SeoAuditCrawler } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.crawler';
import { SeoAuditService } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service';
import { SeoCreditsService } from '@post0/nestjs-libraries/database/prisma/seo/seo.credits.service';
import { SeoWebsiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.website.service';
import { SeoOverviewService } from '@post0/nestjs-libraries/database/prisma/seo/seo.overview.service';
import { SeoPlanService } from '@post0/nestjs-libraries/database/prisma/seo/seo.plan.service';
import { AiRecommendService } from '@post0/nestjs-libraries/ai-recommend/ai-recommend.service';
import { ListenerRepository } from '@post0/nestjs-libraries/database/prisma/listeners/listener.repository';
import { LaunchpadRepository } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.repository';
import { LaunchpadService } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.service';
import { LeagueRepository } from '@post0/nestjs-libraries/database/prisma/league/league.repository';
import { LeagueService } from '@post0/nestjs-libraries/database/prisma/league/league.service';
import { AgentRunRepository } from '@post0/nestjs-libraries/database/prisma/agent-run/agent-run.repository';
import { AgentRunService } from '@post0/nestjs-libraries/database/prisma/agent-run/agent-run.service';
import { ListenerService } from '@post0/nestjs-libraries/database/prisma/listeners/listener.service';
import { ListeningManager } from '@post0/nestjs-libraries/listening/listening.manager';

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [
    PrismaService,
    PrismaRepository,
    PrismaTransaction,
    UsersService,
    UsersRepository,
    OrganizationService,
    WorkspaceRepository,
    OrganizationRepository,
    SubscriptionService,
    SubscriptionRepository,
    NotificationService,
    NotificationsRepository,
    WebhooksRepository,
    WebhooksService,
    IntegrationService,
    IntegrationRepository,
    PostsService,
    PostsRepository,
    StripeService,
    PaymentService,
    PaymentProviderManager,
    RevenueCatProvider,
    AttributionService,
    AttributionProviderManager,
    LeadJourneyProvider,
    SignatureRepository,
    AutopostRepository,
    AutopostService,
    SignatureService,
    InspirationRepository,
    InspirationService,
    MediaService,
    MediaRepository,
    AgenciesService,
    AgenciesRepository,
    IntegrationManager,
    RefreshIntegrationService,
    ExtractContentService,
    OpenaiService,
    DeepgramService,
    ClippingService,
    ClippingRepository,
    VideoProjectService,
    VideoProjectRepository,
    ToolsService,
    CommentsService,
    HookScoreRepository,
    MilestonesService,
    MilestonesRepository,
    WeeklyResultService,
    WeeklyResultRepository,
    AppRecordingRenderer,
    FalService,
    EmailService,
    TrackService,
    ShortLinkService,
    SetsService,
    SetsRepository,
    ThirdPartyRepository,
    ThirdPartyService,
    SecretRotationRepository,
    SecretRotationService,
    OAuthRepository,
    OAuthService,
    VideoManager,
    AnnouncementsRepository,
    AnnouncementsService,
    ErrorsRepository,
    ErrorsService,
    AuthIdentityRepository,
    AuthIdentityService,
    Post0AccessService,
    Post0BatchRepository,
    Post0ReferralRepository,
    Post0BatchService,
    SharedDraftService,
    SharedDraftRepository,
    AdminStatsRepository,
    AdminStatsService,
    DataforseoService,
    AhrefsService,
    SiteCheckService,
    SeoRepository,
    SeoService,
    SeoLookupService,
    SeoTrackerService,
    SeoRankTrackerService,
    SeoSiteService,
    SeoAuditRepository,
    SeoAuditCrawler,
    SeoAuditService,
    SeoCreditsService,
    SeoWebsiteService,
    SeoOverviewService,
    SeoPlanService,
    SeoStrengthRepository,
    SeoStrengthService,
    AiRecommendService,
    ListenerRepository,
    ListenerService,
    AgentRunRepository,
    AgentRunService,
    LeagueRepository,
    LeagueService,
    LaunchpadRepository,
    LaunchpadService,
    ListeningManager,
  ],
  get exports() {
    return this.providers;
  },
})
export class DatabaseModule {}
