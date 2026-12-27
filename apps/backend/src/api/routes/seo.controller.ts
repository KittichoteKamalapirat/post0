import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ThrottlerRealIpGuard } from '@post0/nestjs-libraries/throttler/throttler.provider';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { SeoLookupService } from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import { SeoTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service';
import { SeoSiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.site.service';
import {
  CheckSeoRanksDto,
  ListSeoLookupsDto,
  SearchSeoKeywordsDto,
  SeoWebsiteDto,
  StartSeoCheckDto,
  StartSeoTrackerDto,
  SuggestSeoQuestionsDto,
  UpdateSeoTrackerDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

@ApiTags('SEO')
@Controller('/seo')
export class SeoController {
  constructor(
    private _seoService: SeoService,
    private _seoLookupService: SeoLookupService,
    private _seoTrackerService: SeoTrackerService,
    private _seoSiteService: SeoSiteService
  ) {}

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

  @Get('/checks/:id/todos')
  getTodos(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._seoService.getTodos(org.id, id);
  }

  @Post('/trackers')
  startTracker(
    @GetOrgFromRequest() org: Organization,
    @Body() body: StartSeoTrackerDto
  ) {
    return this._seoTrackerService.start(org.id, body);
  }

  @Put('/trackers/:id')
  updateTracker(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdateSeoTrackerDto
  ) {
    return this._seoTrackerService.setEmail(org.id, id, body);
  }

  @Delete('/trackers/:id')
  stopTracker(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._seoTrackerService.stop(org.id, id);
  }

  @Post('/questions')
  suggestQuestions(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SuggestSeoQuestionsDto
  ) {
    return this._seoService.suggestQuestions(org.id, body);
  }

  @Get('/lookups')
  getLookups(
    @GetOrgFromRequest() org: Organization,
    @Query() { kind }: ListSeoLookupsDto
  ) {
    return this._seoLookupService.getLookups(org.id, kind);
  }

  @Get('/lookups/:id')
  getLookup(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._seoLookupService.getLookup(org.id, id);
  }

  @Post('/keywords')
  searchKeywords(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SearchSeoKeywordsDto
  ) {
    return this._seoLookupService.searchKeywords(org.id, body);
  }

  @Post('/ranks')
  checkRanks(
    @GetOrgFromRequest() org: Organization,
    @Body() body: CheckSeoRanksDto
  ) {
    return this._seoLookupService.checkRanks(org.id, body);
  }

  @Post('/setup')
  setup(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoWebsiteDto
  ) {
    return this._seoSiteService.setup(org.id, body);
  }

  // free, but our server does the visiting, so it has the public tool's limit
  @Post('/site')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 30, ttl: 3600000 } })
  checkSite(@Body() body: SeoWebsiteDto) {
    return this._seoSiteService.check(body);
  }
}
