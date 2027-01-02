import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@post0/nestjs-libraries/user/user.from.request';
import { CheckPolicies } from '@post0/backend/services/auth/permissions/permissions.ability';
import {
  AuthorizationActions,
  Sections,
} from '@post0/backend/services/auth/permissions/permission.exception.class';
import { SeoCreditsService } from '@post0/nestjs-libraries/database/prisma/seo/seo.credits.service';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { SeoLookupService } from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import { SeoTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service';
import { SeoSiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.site.service';
import { SeoRankTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import { SeoAuditService } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service';
import { SeoOverviewService } from '@post0/nestjs-libraries/database/prisma/seo/seo.overview.service';
import { SeoWebsiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.website.service';
import { SeoPlanService } from '@post0/nestjs-libraries/database/prisma/seo/seo.plan.service';
import { SeoStrengthService } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service';
import {
  BuySeoCreditsDto,
  CheckSeoRanksDto,
  ConfirmSeoCreditsDto,
  ListSeoAuditPagesDto,
  ListSeoLookupsDto,
  LoadSeoWebsiteDto,
  MarkSeoPlanDoneDto,
  SearchSeoKeywordsDto,
  SeoRankKeywordsDto,
  SeoStrengthDto,
  SeoWebsiteDto,
  StartSeoCheckDto,
  StartSeoRankTrackerDto,
  StartSeoTrackerDto,
  SuggestSeoQuestionsDto,
  UpdateSeoTrackerDto,
  UpdateSeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

@ApiTags('SEO')
@Controller('/seo')
export class SeoController {
  constructor(
    private _seoService: SeoService,
    private _seoLookupService: SeoLookupService,
    private _seoTrackerService: SeoTrackerService,
    private _seoSiteService: SeoSiteService,
    private _seoRankTrackerService: SeoRankTrackerService,
    private _seoAuditService: SeoAuditService,
    private _seoCreditsService: SeoCreditsService,
    private _seoOverviewService: SeoOverviewService,
    private _seoWebsiteService: SeoWebsiteService,
    private _seoPlanService: SeoPlanService,
    private _seoStrengthService: SeoStrengthService
  ) {}

  @Get('/plan')
  getPlan(@GetOrgFromRequest() org: Organization) {
    return this._seoPlanService.get(org.id);
  }

  @Post('/plan/done')
  markPlanDone(
    @GetOrgFromRequest() org: Organization,
    @Body() body: MarkSeoPlanDoneDto
  ) {
    return this._seoPlanService.markDone(org.id, body);
  }

  @Delete('/plan/done/:id')
  undoPlanDone(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._seoPlanService.undo(org.id, id);
  }

  @Get('/overview')
  getOverview(@GetOrgFromRequest() org: Organization) {
    return this._seoOverviewService.get(org.id);
  }

  // loads the website's Google numbers, which is paid for with credits
  @Post('/overview/site')
  loadWebsite(
    @GetOrgFromRequest() org: Organization,
    @Body() body: LoadSeoWebsiteDto
  ) {
    return this._seoWebsiteService.load(org.id, body);
  }

  // the past 12 months of them, paid for on its own
  @Post('/overview/site/history')
  loadWebsiteHistory(
    @GetOrgFromRequest() org: Organization,
    @Body() body: LoadSeoWebsiteDto
  ) {
    return this._seoWebsiteService.loadHistory(org.id, body);
  }

  @Put('/overview/site')
  updateWebsite(
    @GetOrgFromRequest() org: Organization,
    @Body() body: UpdateSeoWebsiteDto
  ) {
    return this._seoWebsiteService.setWeekly(org.id, body);
  }

  // the strength of the websites the workspace watches, free
  @Get('/strength')
  getStrength(@GetOrgFromRequest() org: Organization) {
    return this._seoStrengthService.get(org.id);
  }

  @Post('/strength')
  watchWebsite(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoStrengthDto
  ) {
    return this._seoStrengthService.add(org.id, body);
  }

  // named in the body, which keeps the website out of logged addresses
  @Delete('/strength')
  unwatchWebsite(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoStrengthDto
  ) {
    return this._seoStrengthService.remove(org.id, body);
  }

  // packs of extra credits, for who manages billing
  @Get('/credits')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  getCreditPacks(@GetOrgFromRequest() org: Organization) {
    return this._seoCreditsService.list(org.id);
  }

  @Post('/credits/checkout')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  buyCredits(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Body() { pack }: BuySeoCreditsDto
  ) {
    return this._seoCreditsService.buy(org, user, pack);
  }

  @Post('/credits/confirm')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  confirmCredits(
    @GetOrgFromRequest() org: Organization,
    @Body() { session }: ConfirmSeoCreditsDto
  ) {
    return this._seoCreditsService.confirm(org.id, session);
  }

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

  @Get('/rank-trackers')
  getRankTracker(@GetOrgFromRequest() org: Organization) {
    return this._seoRankTrackerService.get(org.id);
  }

  @Post('/rank-trackers')
  startRankTracker(
    @GetOrgFromRequest() org: Organization,
    @Body() body: StartSeoRankTrackerDto
  ) {
    return this._seoRankTrackerService.start(org.id, body);
  }

  @Put('/rank-trackers/:id')
  updateRankTracker(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdateSeoTrackerDto
  ) {
    return this._seoRankTrackerService.setEmail(org.id, id, body);
  }

  @Put('/rank-trackers/:id/keywords')
  updateRankKeywords(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: SeoRankKeywordsDto
  ) {
    return this._seoRankTrackerService.setKeywords(org.id, id, body);
  }

  @Delete('/rank-trackers/:id')
  stopRankTracker(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._seoRankTrackerService.stop(org.id, id);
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

  // the icon of the website typed on the first visit, free. A POST, though it
  // only reads: it visits a website and counts toward a limit, which another
  // site must not set off, and the domain stays out of logged addresses
  @Post('/website/icon')
  getWebsiteIcon(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoWebsiteDto
  ) {
    return this._seoSiteService.icon(org.id, body);
  }

  @Post('/setup')
  setup(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoWebsiteDto
  ) {
    return this._seoSiteService.setup(org.id, body);
  }

  @Post('/site')
  checkSite(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoWebsiteDto
  ) {
    return this._seoSiteService.check(org.id, body);
  }

  // every page of a website, read in the background
  @Get('/audits')
  getAudits(@GetOrgFromRequest() org: Organization) {
    return this._seoAuditService.list(org.id);
  }

  @Post('/audits')
  startAudit(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SeoWebsiteDto
  ) {
    return this._seoAuditService.start(org.id, body);
  }

  @Get('/audits/:id')
  getAudit(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Query() { page }: ListSeoAuditPagesDto
  ) {
    return this._seoAuditService.get(org.id, id, page);
  }

  @Post('/audits/:id/cancel')
  cancelAudit(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._seoAuditService.cancel(org.id, id);
  }
}
