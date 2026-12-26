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
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { Organization } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { ListenerService } from '@post0/nestjs-libraries/database/prisma/listeners/listener.service';
import {
  GetMatchesDto,
  SaveListenerDto,
  UpdateMatchDto,
} from '@post0/nestjs-libraries/dtos/listeners/listener.dto';
import { CheckPolicies } from '@post0/backend/services/auth/permissions/permissions.ability';
import {
  AuthorizationActions,
  Sections,
} from '@post0/backend/services/auth/permissions/permission.exception.class';

@ApiTags('Listeners')
@Controller('/listeners')
export class ListenersController {
  constructor(private _listenerService: ListenerService) {}

  @Get('/')
  getListeners(@GetOrgFromRequest() org: Organization) {
    return this._listenerService.list(org.id);
  }

  @Get('/matches')
  getMatches(
    @GetOrgFromRequest() org: Organization,
    @Query() query: GetMatchesDto
  ) {
    return this._listenerService.matches(org.id, query);
  }

  @Put('/matches/:id')
  updateMatch(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdateMatchDto
  ) {
    return this._listenerService.updateMatch(org.id, id, body);
  }

  @Post('/')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  createListener(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SaveListenerDto
  ) {
    return this._listenerService.create(org.id, body);
  }

  @Put('/:id')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  updateListener(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: SaveListenerDto
  ) {
    return this._listenerService.update(org.id, id, body);
  }

  // No policy, a workspace whose plan ended can still delete
  @Delete('/:id')
  removeListener(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._listenerService.remove(org.id, id);
  }

  @Post('/:id/run')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  runListener(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._listenerService.runNow(org.id, id);
  }
}
