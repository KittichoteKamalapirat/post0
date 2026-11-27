import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthService } from '@post0/backend/services/auth/auth.service';
import { StripeService } from '@post0/nestjs-libraries/services/stripe.service';
import { PoliciesGuard } from '@post0/backend/services/auth/permissions/permissions.guard';
import { PermissionsService } from '@post0/backend/services/auth/permissions/permissions.service';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { UploadModule } from '@post0/nestjs-libraries/upload/upload.module';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { ExtractContentService } from '@post0/nestjs-libraries/openai/extract.content.service';
import { CodesService } from '@post0/nestjs-libraries/services/codes.service';
import { PublicIntegrationsController } from '@post0/backend/public-api/routes/v1/public.integrations.controller';
import { PublicAuthMiddleware } from '@post0/backend/services/auth/public.auth.middleware';
import { SuperAdminGuard } from '@post0/backend/services/auth/super.admin.guard';

const authenticatedController = [PublicIntegrationsController];
@Module({
  imports: [UploadModule],
  controllers: process.env.MCP_ONLY ? [] : [...authenticatedController],
  providers: [
    AuthService,
    StripeService,
    OpenaiService,
    ExtractContentService,
    PoliciesGuard,
    PermissionsService,
    CodesService,
    IntegrationManager,
    SuperAdminGuard,
  ],
  get exports() {
    return [...this.imports, ...this.providers];
  },
})
export class PublicApiModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PublicAuthMiddleware).forRoutes(...authenticatedController);
  }
}

