'use client';

import { useEffect } from 'react';

// WebMCP (https://webmachinelearning.github.io/webmcp/): lets an AI agent in
// the visitor's browser search the site and read Post0's facts as tools.
type Post0WebMcpTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
};

type ToolRegistry = {
  registerTool: (tool: unknown, options?: { signal?: AbortSignal }) => unknown;
};

const text = async (path: string) => {
  const response = await fetch(path, { headers: { Accept: 'text/markdown' } });
  return { content: [{ type: 'text', text: await response.text() }] };
};

const tools: Post0WebMcpTool[] = [
  {
    name: 'search_post0_site',
    title: 'Search Post0',
    description:
      'Search Post0 guides, comparisons, pricing and help pages. Returns matching pages as Markdown links.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'What to look for' } },
      required: ['query'],
    },
    execute: ({ query }) =>
      text(`/.well-known/search?q=${encodeURIComponent(String(query ?? ''))}`),
  },
  {
    name: 'get_post0_overview',
    title: 'Post0 facts',
    description:
      'Get Post0 key facts: supported platforms, limits, free plan, pricing and FAQ, as Markdown.',
    inputSchema: { type: 'object', properties: {} },
    execute: () => text('/llms.txt'),
  },
  {
    name: 'get_post0_mcp_setup',
    title: 'Connect Post0 to an AI assistant',
    description:
      'Get the Post0 MCP server card with the URL to add Post0 to ChatGPT, Claude or another MCP client.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => {
      const response = await fetch('/mcp/server-card');
      return {
        content: [{ type: 'text', text: await response.text() }],
      };
    },
  },
];

export function Post0WebMcp(): null {
  useEffect(() => {
    const scope = window as unknown as { toolManager?: ToolRegistry };
    const modelContext = (
      document as unknown as { modelContext?: ToolRegistry }
    ).modelContext;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    for (const tool of tools) {
      const { name, title, description, inputSchema, execute } = tool;
      try {
        if (scope.toolManager) {
          void Promise.resolve(
            scope.toolManager.registerTool(
              {
                name,
                title,
                naturalLanguageProperties: {
                  description,
                  inputSchema,
                  outputSchema: { type: 'object' },
                },
                execute,
              },
              options
            )
          ).catch(() => undefined);
        } else if (modelContext?.registerTool) {
          modelContext.registerTool(
            { name, title, description, inputSchema, execute },
            options
          );
        }
      } catch {
        // A browser without WebMCP support, or a tool already registered.
      }
    }
    return () => controller.abort();
  }, []);
  return null;
}
