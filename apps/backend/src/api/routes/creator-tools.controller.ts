import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { ToolsService } from '@post0/nestjs-libraries/database/prisma/tools/tools.service';
import {
  HookPostsDto,
  HookTestDto,
} from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import { GradeAccountDto } from '@post0/nestjs-libraries/dtos/tools/grade.account.dto';
import { RisingTopicsDto } from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';
import { FormatBreakdownDto } from '@post0/nestjs-libraries/dtos/tools/format.breakdown.dto';
import { AD_PICTURE_SIZE } from '@post0/nestjs-libraries/dtos/tools/ad.score.dto';

const AD_PICTURE = { limits: { fileSize: AD_PICTURE_SIZE, files: 1 } };

@ApiTags('Creator tools')
@Controller('/creator-tools')
export class CreatorToolsController {
  constructor(private _toolsService: ToolsService) {}

  @Get('/')
  getTools(@GetOrgFromRequest() org: Organization) {
    return this._toolsService.getTools(org.id);
  }

  @Post('/hook-test')
  testHook(@GetOrgFromRequest() org: Organization, @Body() body: HookTestDto) {
    return this._toolsService.testHook(org.id, body);
  }

  @Post('/hook-test/:id/posts')
  linkHook(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: HookPostsDto
  ) {
    return this._toolsService.linkHook(org.id, id, body);
  }

  @Get('/hook-results')
  hookResults(
    @GetOrgFromRequest() org: Organization,
    @Query() query: GradeAccountDto
  ) {
    return this._toolsService.hookResults(org, query);
  }

  @Post('/format')
  breakDownFormat(
    @GetOrgFromRequest() org: Organization,
    @Body() body: FormatBreakdownDto
  ) {
    return this._toolsService.breakDownFormat(org.id, body);
  }

  @Post('/rising')
  findRisingTopics(
    @GetOrgFromRequest() org: Organization,
    @Body() body: RisingTopicsDto
  ) {
    return this._toolsService.findRisingTopics(org.id, body);
  }

  @Post('/ad-score')
  @UseInterceptors(FileInterceptor('file', AD_PICTURE))
  scoreAd(
    @GetOrgFromRequest() org: Organization,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this._toolsService.scoreAd(org.id, file?.buffer);
  }

  @Post('/grade')
  gradeAccount(
    @GetOrgFromRequest() org: Organization,
    @Body() body: GradeAccountDto
  ) {
    return this._toolsService.gradeAccount(org, body);
  }

  @Post('/next')
  whatNext(
    @GetOrgFromRequest() org: Organization,
    @Body() body: GradeAccountDto
  ) {
    return this._toolsService.whatNext(org, body);
  }
}
