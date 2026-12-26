import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import {
  StartSeoCheckDto,
  SuggestSeoQuestionsDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

@ApiTags('SEO')
@Controller('/seo')
export class SeoController {
  constructor(private _seoService: SeoService) {}

  @Get('/checks')
  getChecks(@GetOrgFromRequest() org: Organization) {
    return this._seoService.getChecks(org.id);
  }

  @Post('/checks')
  startCheck(
    @GetOrgFromRequest() org: Organization,
    @Body() body: StartSeoCheckDto
  ) {
    return this._seoService.startCheck(org.id, body);
  }

  @Get('/checks/:id')
  getCheck(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._seoService.getCheck(org.id, id);
  }

  @Post('/questions')
  suggestQuestions(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SuggestSeoQuestionsDto
  ) {
    return this._seoService.suggestQuestions(org.id, body);
  }
}
