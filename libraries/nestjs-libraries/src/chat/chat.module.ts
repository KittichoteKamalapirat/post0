import { Global, Module } from '@nestjs/common';
import { LoadToolsService } from '@gitroom/nestjs-libraries/chat/load.tools.service';
import { MastraService } from '@gitroom/nestjs-libraries/chat/mastra.service';
import { toolList } from '@gitroom/nestjs-libraries/chat/tools/tool.list';
import { OpenAiFileIngestionService } from '@gitroom/nestjs-libraries/chat/openai-file-ingestion.service';
import { Post0ChatGptToolsService } from '@gitroom/nestjs-libraries/chat/post0-chatgpt-tools.service';
import { McpRelayService } from '@gitroom/nestjs-libraries/chat/mcp.relay.service';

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
