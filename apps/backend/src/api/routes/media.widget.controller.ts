import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Request } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { FileInterceptor } from '@nestjs/platform-express';
import { GetOrgFromRequest } from '@post0/nestjs-libraries/user/org.from.request';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { streamUploadOptions } from '@post0/nestjs-libraries/upload/multer.stream.engine';

@ApiTags('Media')
@Controller('/media-widget')
export class MediaWidgetController {
  constructor(private _mediaService: MediaService) {}

  @Post('/upload')
  @UseInterceptors(FileInterceptor('file', streamUploadOptions()))
  async upload(
    @GetOrgFromRequest() org: Organization,
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File,
    @Body('adjust') adjust: string = 'false'
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    return this._mediaService.saveUploadSessionFile(
      org.id,
      // @ts-ignore
      req.uploadSession,
      file.filename,
      file.path,
      file.originalname,
      adjust === 'true'
    );
  }

  @Get('/status')
  status(@GetOrgFromRequest() org: Organization, @Req() req: Request) {
    // @ts-ignore
    return this._mediaService.getUploadSession(org.id, req.uploadSession);
  }
}
