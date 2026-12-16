import { Body, Controller, Headers, Post } from '@nestjs/common';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { Post0BatchService } from '@gitroom/nestjs-libraries/database/prisma/post0/post0-batch.service';
// iOS omits settings.__type. mapTypeToPost resolves it from the workspace before DTO validation.
import type { CreatePostDto } from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';

@Controller('/post0/video-batches')
export class Post0BatchesController {
  constructor(private batches: Post0BatchService) {}

  @Post('/')
  create(
    @GetOrgFromRequest() organization: Organization,
    @GetUserFromRequest() user: User,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() body: CreatePostDto
  ) {
    return this.batches.create(organization.id, user.id, idempotencyKey, body);
  }
}
