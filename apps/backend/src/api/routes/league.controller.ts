import { Body, Controller, Delete, Get, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { LeagueService } from '@post0/nestjs-libraries/database/prisma/league/league.service';
import { JoinLeagueDto } from '@post0/nestjs-libraries/dtos/league/league.dto';

@ApiTags('League')
@Controller('/league')
export class LeagueController {
  constructor(private _leagueService: LeagueService) {}

  @Get('/')
  getLeague(@GetOrgFromRequest() org: Organization) {
    return this._leagueService.getLeague(org.id);
  }

  @Post('/')
  join(@GetOrgFromRequest() org: Organization, @Body() body: JoinLeagueDto) {
    return this._leagueService.join(org.id, body);
  }

  @Put('/')
  rename(@GetOrgFromRequest() org: Organization, @Body() body: JoinLeagueDto) {
    return this._leagueService.rename(org.id, body);
  }

  @Delete('/')
  leave(@GetOrgFromRequest() org: Organization) {
    return this._leagueService.leave(org.id);
  }
}
