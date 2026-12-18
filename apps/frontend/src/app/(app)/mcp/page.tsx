import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import {
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
} from '@post0/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  title: 'Post0 MCP: Post from Claude, ChatGPT, Codex and Cursor',
  description:
    'Connect Post0 to Claude, ChatGPT, Codex, Cursor or any MCP client with one URL. Sign in with your Post0 account, then draft, schedule or publish posts from chat.',
  path: '/mcp',
});

const MCP_URL = `${POST0_SITE.url}/api/mcp-oauth-dynamic`;

// Backticks in a sentence mark text to show as code, such as a command or path.
const withInlineCode = (text: string) =>
  text.split('`').map((part, index) =>
    index % 2 ? (
      <code
        key={index}
        className="rounded-[4px] bg-[#f4f1ea] px-1.5 py-0.5 text-[0.9em] text-[#151515]"
      >
        {part}
      </code>
    ) : (
      part
    )
  );

// Lets the URL wrap after a slash, never inside a word or after a hyphen.
const urlWithBreaks = (url: string) =>
  url.split(/(?<=[a-z0-9]\/)/i).map((part, index) => (
    <span key={index} className="whitespace-nowrap">
      {index > 0 && <wbr />}
      {part}
    </span>
  ));

const SETUP: {
  client: string;
  steps: string[];
  codeLabel?: string;
  code?: string;
}[] = [
  {
    client: 'Claude (web, desktop and mobile)',
    steps: [
      'Open Settings, then Connectors, and choose Add custom connector.',
      'Name it Post0 and paste the URL above.',
      'Choose Connect and sign in to Post0 in the window that opens.',
    ],
  },
  {
    client: 'Claude Code',
    steps: [
      'Run the command below, then run `/mcp` in Claude Code and pick post0 to sign in.',
    ],
    codeLabel: 'Terminal',
    code: `claude mcp add --transport http post0 ${MCP_URL}`,
  },
  {
    client: 'ChatGPT',
    steps: [
      'Turn on developer mode in Settings, Apps, Advanced settings.',
      'Choose Create app, paste the URL above and pick OAuth as the authentication.',
      'Choose Create and sign in to Post0 when asked.',
    ],
  },
  {
    client: 'Codex',
    steps: [
      'Add the lines below to `~/.codex/config.toml`.',
      'Run `codex mcp login post0` and sign in to Post0 in the browser.',
    ],
    codeLabel: 'config.toml',
    code: `[mcp_servers.post0]\nurl = "${MCP_URL}"`,
  },
  {
    client: 'Cursor',
    steps: [
      'Add the server below to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project).',
      'Open Cursor Settings, then MCP, and choose Connect next to post0 to sign in.',
    ],
    codeLabel: 'mcp.json',
    code: JSON.stringify({ mcpServers: { post0: { url: MCP_URL } } }, null, 2),
  },
  {
    client: 'Any other MCP client',
    steps: [
      'Add a remote (streamable HTTP) server with the URL above. Post0 supports OAuth 2.1 with PKCE and dynamic client registration, so the client registers itself and you only sign in.',
    ],
  },
];

const TOOLS: { name: string; description: string }[] = [
  {
    name: 'getPost0Profile',
    description: 'Shows which Post0 workspace the connection belongs to.',
  },
  {
    name: 'listPost0Channels',
    description:
      'Lists your connected channels, such as TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest where enabled.',
  },
  {
    name: 'inspectPost0Channel',
    description:
      'Reads one channel’s posting rules and settings, so the assistant fills them in correctly.',
  },
  {
    name: 'createPost0VideoPost',
    description:
      'Creates a draft, a scheduled post or an immediate post with one video on one channel (not Pinterest).',
  },
  {
    name: 'createPost0PhotoPost',
    description:
      'Creates a photo post or carousel of up to 35 images, in order, on one channel. On TikTok, the "UPLOAD" posting method sends the slideshow to your TikTok inbox as a draft instead of publishing it.',
  },
  {
    name: 'createPost0PinterestPin',
    description:
      'Creates an image or video Pin on a Pinterest board, as a draft, scheduled or right away.',
  },
  {
    name: 'createPost0UploadUrl',
    description:
      'Gives the assistant a temporary upload link for a file on your computer, so tools like Codex and Claude Code can post local images and videos. The link expires after 3 hours.',
  },
  {
    name: 'listPost0Inspiration',
    description:
      'Reads the Instagram, TikTok and YouTube links you saved in Inspiration, with your notes, so the assistant can suggest video ideas from them.',
  },
  {
    name: 'savePost0Inspiration',
    description: 'Saves a video link to Inspiration, with a note and channels.',
  },
  {
    name: 'updatePost0Inspiration',
    description:
      'Changes the note or channels of a saved link, or marks it as used.',
  },
];

const LIMITS = [
  'Media is a public https link, or a local file the assistant uploads with `createPost0UploadUrl`. Images are JPEG, PNG or WebP up to 10 MB, and videos are MP4 up to 1 GB.',
  'A post has one video or up to 35 images.',
  'The photo, upload and Inspiration tools are on the public URL above. The ChatGPT app keeps its reviewed tool set for now.',
  'Channels are connected in the Post0 app, not through MCP.',
  'The assistant can only reach the workspace you signed in to. You can see and revoke connected apps in Settings, Apps.',
];

export default function Post0McpPage() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd data={post0Graph(post0OrganizationSchema)} />
      <Post0SiteHeader />

      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-6xl">
            Use Post0 from your AI assistant
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            Post0 has an MCP server, so Claude, ChatGPT, Codex, Cursor and other
            MCP clients can draft, schedule and publish posts to your connected
            channels. Add one URL, sign in with your Post0 account, and you are
            done. There is no API key or app to create.
          </p>

          <div className="mt-8 rounded-[12px] border border-[#e5dfd5] bg-white p-5">
            <p className="text-sm font-semibold uppercase tracking-wide text-[#625f58]">
              MCP server URL
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <code className="min-w-0 break-words text-lg font-semibold">
                {urlWithBreaks(MCP_URL)}
              </code>
              <Post0CopyButton
                text={MCP_URL}
                label="Copy URL"
                className="border-[#d9d4ca] bg-white text-[#151515] hover:bg-[#f4f1ea]"
              />
            </div>
          </div>

          <h2 className="mt-12 text-3xl font-bold">Set it up</h2>
          <div className="mt-6 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {SETUP.map((item) => (
              <section key={item.client} className="py-6">
                <h3 className="text-xl font-semibold">{item.client}</h3>
                <ol className="mt-3 list-decimal space-y-2 ps-6 leading-7 text-[#625f58]">
                  {item.steps.map((step) => (
                    <li key={step}>{withInlineCode(step)}</li>
                  ))}
                </ol>
                {item.code && (
                  <div className="mt-4 rounded-[8px] bg-[#151515] text-[#fbfaf7]">
                    <div className="flex items-center justify-between gap-3 border-b border-white/10 py-2 pe-3 ps-4">
                      <span className="text-xs text-[#a8a29e]">
                        {item.codeLabel}
                      </span>
                      <Post0CopyButton
                        text={item.code}
                        className="border-white/20 bg-transparent text-white hover:bg-white/10"
                      />
                    </div>
                    <pre className="whitespace-pre-wrap p-4 text-sm leading-6 [overflow-wrap:anywhere]">
                      <code>{item.code}</code>
                    </pre>
                  </div>
                )}
              </section>
            ))}
          </div>

          <h2 className="mt-12 text-3xl font-bold">Tools</h2>
          <div className="mt-6 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {TOOLS.map((tool) => (
              <section key={tool.name} className="py-5">
                <h3 className="font-mono text-lg font-semibold">{tool.name}</h3>
                <p className="mt-2 leading-7 text-[#625f58]">
                  {tool.description}
                </p>
              </section>
            ))}
          </div>

          <h2 className="mt-12 text-3xl font-bold">Good to know</h2>
          <ul className="mt-6 list-disc space-y-3 ps-6 leading-7 text-[#625f58]">
            {LIMITS.map((limit) => (
              <li key={limit}>{withInlineCode(limit)}</li>
            ))}
          </ul>

          <p className="mt-10 text-[#625f58]">
            Questions? Email{' '}
            <a
              href={`mailto:${POST0_SITE.email}`}
              className="font-semibold text-[#151515] underline underline-offset-4"
            >
              {POST0_SITE.email}
            </a>{' '}
            or read the{' '}
            <Link
              href="/faq"
              className="font-semibold text-[#151515] underline underline-offset-4"
            >
              FAQ
            </Link>
            .
          </p>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
