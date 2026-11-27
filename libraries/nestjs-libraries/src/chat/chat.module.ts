import { Global, Module } from '@nestjs/common';
import { LoadToolsService } from '@post0/nestjs-libraries/chat/load.tools.service';
import { MastraService } from '@post0/nestjs-libraries/chat/mastra.service';
import { toolList } from '@post0/nestjs-libraries/chat/tools/tool.list';
import { OpenAiFileIngestionService } from '@post0/nestjs-libraries/chat/openai-file-ingestion.service';
import { Post0ChatGptToolsService } from '@post0/nestjs-libraries/chat/post0-chatgpt-tools.service';
import { McpRelayService } from '@post0/nestjs-libraries/chat/mcp.relay.service';

@Global()
@Module({
  providers: [
    MastraService,
    LoadToolsService,
    McpRelayService,
    OpenAiFileIngestionService,
    Post0ChatGptToolsService,
    ...toolList,
  ],
  get exports() {
    return this.providers;
  },
})
export class ChatModule {}
