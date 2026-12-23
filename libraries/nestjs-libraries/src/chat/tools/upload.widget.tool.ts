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
Call this when the user wants to post a file from their device, or attached an image or video in the chat and this app cannot send attached files to tools (when it can, use uploadPost0Files instead): ask the user to drop the same file into the upload box. When the media is already on a public HTTPS link, use that link instead.
The box is only displayed by apps that support MCP Apps (interactive UI); in any other app nothing appears, and local files go through the public API (POST /public/v1/upload with an API key).
In the same reply, ask the user where and when to post, unless they already said: the box does not send a message when the upload ends, it only adds the uploaded files to your context, so the conversation continues with the user's next message.
Returns a sessionId. On the user's next message, use the paths of the uploaded files from your context, or read them with uploadWidgetStatusTool if they are not there.`,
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
