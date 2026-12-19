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
import { InspirationService } from '@post0/nestjs-libraries/database/prisma/inspirations/inspiration.service';
import {
  GetInspirationsDto,
  InspirationUrlDto,
  SaveInspirationDto,
  UpdateInspirationDto,
} from '@post0/nestjs-libraries/dtos/inspirations/inspiration.dto';

@ApiTags('Inspirations')
@Controller('/inspirations')
export class InspirationsController {
  constructor(private _inspirationService: InspirationService) {}

  @Get('/')
  getInspirations(
    @GetOrgFromRequest() org: Organization,
    @Query() query: GetInspirationsDto
  ) {
    return this._inspirationService.list(org.id, query);
  }

  @Post('/preview')
  previewInspiration(
    @GetOrgFromRequest() org: Organization,
    @Body() body: InspirationUrlDto
  ) {
    return this._inspirationService.preview(org.id, body.url);
  }

  @Post('/')
  saveInspiration(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SaveInspirationDto
  ) {
    return this._inspirationService.save(org.id, body);
  }

  @Put('/:id')
  updateInspiration(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdateInspirationDto
  ) {
    return this._inspirationService.update(org.id, id, body);
  }

  @Delete('/:id')
  removeInspiration(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._inspirationService.remove(org.id, id);
  }

  @Post('/:id/restore')
  restoreInspiration(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._inspirationService.restore(org.id, id);
  }
}
