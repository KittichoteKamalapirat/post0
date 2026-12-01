import { Body, Controller, Headers, Post } from '@nestjs/common';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@post0/nestjs-libraries/user/user.from.request';
import { Post0BatchService } from '@post0/nestjs-libraries/database/prisma/post0/post0-batch.service';
import { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';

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
