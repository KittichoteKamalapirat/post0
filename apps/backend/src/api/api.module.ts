import { WorkspaceService } from '@post0/nestjs-libraries/database/prisma/organizations/workspace.service';
import { MiddlewareConsumer, Module, NestModule, Type } from '@nestjs/common';
import { AuthController } from '@post0/backend/api/routes/auth.controller';
import { AuthService } from '@post0/backend/services/auth/auth.service';
import { UsersController } from '@post0/backend/api/routes/users.controller';
import { AuthMiddleware } from '@post0/backend/services/auth/auth.middleware';
import { GuestMiddleware } from '@post0/backend/services/auth/guest.middleware';
import { StripeService } from '@post0/nestjs-libraries/services/stripe.service';
import { PaymentController } from '@post0/backend/api/routes/payment.controller';
import { PaymentService } from '@post0/nestjs-libraries/services/payment/payment.service';
import { PaymentProviderManager } from '@post0/nestjs-libraries/services/payment/payment.provider.manager';
import { RevenueCatProvider } from '@post0/nestjs-libraries/services/payment/providers/revenuecat.provider';
import { AnalyticsController } from '@post0/backend/api/routes/analytics.controller';
import { PoliciesGuard } from '@post0/backend/services/auth/permissions/permissions.guard';
import { PermissionsService } from '@post0/backend/services/auth/permissions/permissions.service';
import { IntegrationsController } from '@post0/backend/api/routes/integrations.controller';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { SettingsController } from '@post0/backend/api/routes/settings.controller';
import { PostsController } from '@post0/backend/api/routes/posts.controller';
import { MediaController } from '@post0/backend/api/routes/media.controller';
import { ClippingController } from '@post0/backend/api/routes/clipping.controller';
import { MediaWidgetController } from '@post0/backend/api/routes/media.widget.controller';
import { McpFilesController } from '@post0/backend/api/routes/mcp.files.controller';
import { UploadWidgetAuthMiddleware } from '@post0/backend/services/auth/upload.widget.auth.middleware';
import { ClippingWidgetController } from '@post0/backend/api/routes/clipping.widget.controller';
import { ClippingWidgetAuthMiddleware } from '@post0/backend/services/auth/clipping.widget.auth.middleware';
import { UploadModule } from '@post0/nestjs-libraries/upload/upload.module';
import { BillingController } from '@post0/backend/api/routes/billing.controller';
import { NotificationsController } from '@post0/backend/api/routes/notifications.controller';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { ExtractContentService } from '@post0/nestjs-libraries/openai/extract.content.service';
import { CodesService } from '@post0/nestjs-libraries/services/codes.service';
import { CopilotController } from '@post0/backend/api/routes/copilot.controller';
import { PublicController } from '@post0/backend/api/routes/public.controller';
import { RootController } from '@post0/backend/api/routes/root.controller';
import { TrackService } from '@post0/nestjs-libraries/track/track.service';
import { ShortLinkService } from '@post0/nestjs-libraries/short-linking/short.link.service';
import { WebhookController } from '@post0/backend/api/routes/webhooks.controller';
import { SignatureController } from '@post0/backend/api/routes/signature.controller';
import { InspirationsController } from '@post0/backend/api/routes/inspirations.controller';
import { VideoProjectsController } from '@post0/backend/api/routes/video-projects.controller';
import { CreatorToolsController } from '@post0/backend/api/routes/creator-tools.controller';
import { AutopostController } from '@post0/backend/api/routes/autopost.controller';
import { SetsController } from '@post0/backend/api/routes/sets.controller';
import { ThirdPartyController } from '@post0/backend/api/routes/third-party.controller';
import { MonitorController } from '@post0/backend/api/routes/monitor.controller';
import { NoAuthIntegrationsController } from '@post0/backend/api/routes/no.auth.integrations.controller';
import { EnterpriseController } from '@post0/backend/api/routes/enterprise.controller';
import { OAuthAppController } from '@post0/backend/api/routes/oauth-app.controller';
import { ApprovedAppsController } from '@post0/backend/api/routes/approved-apps.controller';
import {
  OAuthController,
  OAuthAuthorizedController,
} from '@post0/backend/api/routes/oauth.controller';
import { AnnouncementsController } from '@post0/backend/api/routes/announcements.controller';
import { AdminController } from '@post0/backend/api/routes/admin.controller';
import { AuthProviderManager } from '@post0/backend/services/auth/providers/providers.manager';
import { GithubProvider } from '@post0/backend/services/auth/providers/github.provider';
import { GoogleProvider } from '@post0/backend/services/auth/providers/google.provider';
import { AppleProvider } from '@post0/backend/services/auth/providers/apple.provider';
import { FarcasterProvider } from '@post0/backend/services/auth/providers/farcaster.provider';
import { WalletProvider } from '@post0/backend/services/auth/providers/wallet.provider';
import { OauthProvider } from '@post0/backend/services/auth/providers/oauth.provider';
import { NativeAuthVerifierService } from '@post0/backend/services/auth/native-auth-verifier.service';
import { Post0BatchesController } from '@post0/backend/api/routes/post0-batches.controller';
import { StripeController } from '@post0/backend/api/routes/stripe.controller';
import { SeoController } from '@post0/backend/api/routes/seo.controller';
import { CommentsController } from '@post0/backend/api/routes/comments.controller';
import { LeagueController } from '@post0/backend/api/routes/league.controller';
import { LaunchpadController } from '@post0/backend/api/routes/launchpad.controller';
import { ListenersController } from '@post0/backend/api/routes/listeners.controller';

const authenticatedController = [
  UsersController,
  AnalyticsController,
  IntegrationsController,
  SettingsController,
  PostsController,
  Post0BatchesController,
  MediaController,
  ClippingController,
  BillingController,
  NotificationsController,
  CopilotController,
  WebhookController,
  SignatureController,
  InspirationsController,
  VideoProjectsController,
  CreatorToolsController,
  AutopostController,
  SetsController,
  ThirdPartyController,
  OAuthAppController,
  ApprovedAppsController,
  OAuthAuthorizedController,
  AnnouncementsController,
  AdminController,
  SeoController,
  ListenersController,
  LeagueController,
  CommentsController,
  LaunchpadController,
];

// What a guest workspace may call, every other authenticated controller is
// denied to it by default
const guestController: Type[] = [
  UsersController,
  IntegrationsController,
  PostsController,
  Post0BatchesController,
  MediaController,
  InspirationsController,
  NotificationsController,
  AnalyticsController,
  AnnouncementsController,
];
const restrictedController = authenticatedController.filter(
  (c) => !guestController.includes(c)
);
@Module({
  imports: [UploadModule],
  controllers: process.env.MCP_ONLY
    ? [
        RootController,
        OAuthController,
        MediaWidgetController,
        McpFilesController,
        ClippingWidgetController,
      ]
    : [
        RootController,
        PaymentController,
        StripeController,
        AuthController,
        PublicController,
        MonitorController,
        EnterpriseController,
        NoAuthIntegrationsController,
        OAuthController,
        MediaWidgetController,
        McpFilesController,
        ClippingWidgetController,
        ...authenticatedController,
      ],
  providers: [
    WorkspaceService,
    AuthService,
    NativeAuthVerifierService,
    StripeService,
    PaymentService,
    PaymentProviderManager,
    RevenueCatProvider,
    OpenaiService,
    ExtractContentService,
    AuthMiddleware,
    UploadWidgetAuthMiddleware,
    PoliciesGuard,
    PermissionsService,
    CodesService,
    IntegrationManager,
    TrackService,
    ShortLinkService,
    AuthProviderManager,
    GithubProvider,
    GoogleProvider,
    AppleProvider,
    FarcasterProvider,
    WalletProvider,
    OauthProvider,
  ],
  get exports() {
    return [...this.imports, ...this.providers];
  },
})
export class ApiModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(AuthMiddleware).forRoutes(...authenticatedController);
    consumer.apply(GuestMiddleware).forRoutes(...restrictedController);
    consumer.apply(UploadWidgetAuthMiddleware).forRoutes(MediaWidgetController);
    consumer
      .apply(ClippingWidgetAuthMiddleware)
      .forRoutes(ClippingWidgetController);
  }
}
