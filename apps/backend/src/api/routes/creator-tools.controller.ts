import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { ToolsService } from '@post0/nestjs-libraries/database/prisma/tools/tools.service';
import { HookTestDto } from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import { GradeAccountDto } from '@post0/nestjs-libraries/dtos/tools/grade.account.dto';
import { RisingTopicsDto } from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';
import { FormatBreakdownDto } from '@post0/nestjs-libraries/dtos/tools/format.breakdown.dto';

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

  @Post('/grade')
  gradeAccount(
    @GetOrgFromRequest() org: Organization,
    @Body() body: GradeAccountDto
  ) {
    return this._toolsService.gradeAccount(org, body);
  }
}
