import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { VideoProjectService } from '@post0/nestjs-libraries/database/prisma/video-projects/video-project.service';
import {
  MakeVideoDto,
  WriteScriptDto,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';

@ApiTags('Video projects')
@Controller('/video-projects')
export class VideoProjectsController {
  constructor(private _videoProjectService: VideoProjectService) {}

  @Get('/')
  getProjects(@GetOrgFromRequest() org: Organization) {
    return this._videoProjectService.getProjects(org.id);
  }

  @Post('/script')
  writeScript(
    @GetOrgFromRequest() org: Organization,
    @Body() body: WriteScriptDto
  ) {
    return this._videoProjectService.writeScript(org.id, body);
  }

  @Post('/')
  makeVideo(
    @GetOrgFromRequest() org: Organization,
    @Body() body: MakeVideoDto
  ) {
    return this._videoProjectService.makeVideo(org.id, body);
  }

  @Get('/:id')
  getProject(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._videoProjectService.getProject(org.id, id);
  }
}
