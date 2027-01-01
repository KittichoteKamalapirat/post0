import { Body, Controller, Get, Post } from '@nestjs/common';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { Organization } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { CommentsService } from '@post0/nestjs-libraries/database/prisma/comments/comments.service';
import { CommentReplyDto } from '@post0/nestjs-libraries/dtos/comments/comment.reply.dto';

@ApiTags('Comments')
@Controller('/comments')
export class CommentsController {
  constructor(private _commentsService: CommentsService) {}

  @Get('/')
  getComments(@GetOrgFromRequest() org: Organization) {
    return this._commentsService.getComments(org.id);
  }

  @Post('/reply')
  reply(@GetOrgFromRequest() org: Organization, @Body() body: CommentReplyDto) {
    return this._commentsService.reply(org.id, body);
  }
}
