import { Global, Module } from '@nestjs/common';
import { LoadToolsService } from '@post0/nestjs-libraries/chat/load.tools.service';
import { MastraService } from '@post0/nestjs-libraries/chat/mastra.service';
import { toolList } from '@post0/nestjs-libraries/chat/tools/tool.list';
import { OpenAiFileIngestionService } from '@post0/nestjs-libraries/chat/openai-file-ingestion.service';
import { Post0McpToolsService } from '@post0/nestjs-libraries/chat/post0-mcp-tools.service';
import { McpFileUploadService } from '@post0/nestjs-libraries/chat/mcp.file.uploads';
import { McpRelayService } from '@post0/nestjs-libraries/chat/mcp.relay.service';

@Global()
@Module({
  providers: [
    MastraService,
    LoadToolsService,
    McpRelayService,
    OpenAiFileIngestionService,
    Post0McpToolsService,
    McpFileUploadService,
    ...toolList,
  ],
  get exports() {
    return this.providers;
  },
})
export class ChatModule {}
