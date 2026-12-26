import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { VideoProjectService } from '@post0/nestjs-libraries/database/prisma/video-projects/video-project.service';
import {
  MakePictureDto,
  MakeSheetDto,
  MakeVideoDto,
  WriteScriptDto,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';

// a wav as long as the longest video is 1.5 MB
const MAX_VOICE = { limits: { fileSize: 3 * 1024 * 1024, files: 1 } };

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

  @Post('/voice')
  @UseInterceptors(FileInterceptor('file', MAX_VOICE))
  saveVoice(
    @GetOrgFromRequest() org: Organization,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this._videoProjectService.saveVoice(org.id, file?.buffer);
  }

  @Post('/picture')
  makePicture(
    @GetOrgFromRequest() org: Organization,
    @Body() body: MakePictureDto
  ) {
    return this._videoProjectService.makePicture(org.id, body);
  }

  @Post('/sheet')
  makeSheet(
    @GetOrgFromRequest() org: Organization,
    @Body() body: MakeSheetDto
  ) {
    return this._videoProjectService.makeSheet(org.id, body);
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
