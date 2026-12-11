import { AgentToolInterface } from '@post0/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { checkAuth } from '@post0/nestjs-libraries/chat/auth.context';
import { UPLOAD_WIDGET_URI } from '@post0/nestjs-libraries/chat/ui/upload.widget';

@Injectable()
export class UploadWidgetTool implements AgentToolInterface {
  constructor(private _mediaService: MediaService) {}
  name = 'uploadWidgetTool';
  mcpOnly = true;

  run() {
    return createTool({
      id: 'uploadWidgetTool',
      description: `Show the user an upload box for images or videos from their own device; the files go to the media library.
Call this whenever the user attaches an image or video in the chat or wants to post a file from their device: chat attachments cannot be passed to other tools, so ask the user to drop the same file into the upload box. When the media is already on a public HTTPS link, use that link instead.
The box is only displayed by apps that support MCP Apps (interactive UI); in any other app nothing appears, and local files go through the public API (POST /public/v1/upload with an API key).
Returns a sessionId: the files the user uploads are reported in the conversation with their path, and can also be read with uploadWidgetStatusTool.`,
      mcp: {
        annotations: {
          title: 'Upload Media From Device',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
        _meta: {
          ui: {
            resourceUri: UPLOAD_WIDGET_URI,
          },
        },
      },
      inputSchema: z.object({}),
      outputSchema: z.object({
        sessionId: z.string().optional(),
        error: z.string().optional(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        try {
          const org = JSON.parse(
            (context?.requestContext as any)?.get('organization') as string
          );
          return {
            sessionId: await this._mediaService.createUploadSession(org.id),
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return { error: `Failed to open the upload widget: ${message}` };
        }
      },
    });
  }
}
