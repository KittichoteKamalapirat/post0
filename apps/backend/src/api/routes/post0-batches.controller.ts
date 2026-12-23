import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@post0/nestjs-libraries/user/user.from.request';
import { Post0BatchService } from '@post0/nestjs-libraries/database/prisma/post0/post0-batch.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { CustomerIoService } from '@post0/nestjs-libraries/customer-io/customer-io.service';
import { PostHogService } from '@post0/nestjs-libraries/posthog/posthog.service';
// Native omits the provider discriminator. Validate after resolving the workspace integration.
import type { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';

@Controller('/post0/video-batches')
export class Post0BatchesController {
  constructor(
    private batches: Post0BatchService,
    private access: Post0AccessService
  ) {}

  @Get('/usage')
  async usage(@GetOrgFromRequest() organization: Organization) {
    const now = new Date();
    return {
      ...(await this.access.usage(organization.id, now)),
      orgId: organization.id,
      resetsAt: new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
      ),
    };
  }

  // The workspace's invite link code and what its invites have earned.
  @Get('/referral')
  async referral(@GetOrgFromRequest() organization: Organization) {
    this.access.assertEnabled();
    const referral = await this.access.referral(organization.id);
    return {
      ...referral,
      orgId: organization.id,
      code: referral.perFriend
        ? await this.access.referralCode(organization.id)
        : null,
    };
  }

  @Post('/')
  async create(
    @GetOrgFromRequest() organization: Organization,
    @GetUserFromRequest() user: User,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() body: CreatePostDto & { sourceDraft?: unknown }
  ) {
    const posts = await this.batches.create(
      organization.id,
      user.id,
      idempotencyKey,
      body
    );
    CustomerIoService.track(user, 'post_scheduled', {
      source: 'ios',
      type: body.type,
      channels: posts.length,
    });
    PostHogService.capture(user.id, 'post_scheduled', {
      provider_count: posts.length,
      type: body.type,
      source: 'ios',
      organization_id: organization.id,
    });
    return posts;
  }
}
