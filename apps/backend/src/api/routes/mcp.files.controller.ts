import { Controller, HttpCode, Param, Put, Req } from '@nestjs/common';
import { Request } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { McpFileUploadService } from '@post0/nestjs-libraries/chat/mcp.file.uploads';

// Where Claude sends the files a user attached for uploadPost0Files. No
// session: the sealed link in the path is the authorization, so the body is
// streamed into storage only for a link the MCP server issued
@ApiTags('MCP')
@Controller('/mcp-files')
export class McpFilesController {
  constructor(private _mcpFileUploadService: McpFileUploadService) {}

  @Put('/upload/:token')
  @HttpCode(200)
  async upload(@Param('token') token: string, @Req() req: Request) {
    await this._mcpFileUploadService.relayUpload(
      token,
      Number(req.headers['content-length']),
      req
    );
    return {};
  }
}
