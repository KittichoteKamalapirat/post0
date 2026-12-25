import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  Post0CodeBlock,
  withInlineCode,
} from '@post0/frontend/components/post0-site/post0-mcp-setup';
import { findPost0Assistant } from '@post0/frontend/components/post0-site/post0-assistants';
import {
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
} from '@post0/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  title: 'Post0 API, CLI and n8n node for developers',
  description:
    'Schedule and publish posts to TikTok, Instagram, YouTube and five more platforms from your own code. REST API with API keys, a command line tool, an n8n node and an MCP server.',
  path: '/developers',
});

const API_BASE = 'https://post0.ai/api/public/v1';

// The routes of apps/backend/src/public-api/routes/v1/public.integrations.controller.ts
// that a developer needs. Keep in step with that controller.
const ENDPOINTS: { method: string; path: string; detail: string }[] = [
  {
    method: 'GET',
    path: '/integrations',
    detail:
      'Connected channels: `id`, `name`, `identifier` (tiktok, instagram, youtube…), `picture`, `disabled`. Add `?group=<id>` to filter by group.',
  },
  {
    method: 'POST',
    path: '/upload',
    detail:
      'Upload an image or video as multipart form data in the `file` field. Returns `id` and `path`.',
  },
  {
    method: 'POST',
    path: '/upload-from-url',
    detail:
      'Copy a public `url` into Post0. Returns `id` and `path`, the same as `/upload`.',
  },
  {
    method: 'POST',
    path: '/posts',
    detail:
      'Create a draft, schedule a post or publish it now on one or more channels. See the example below.',
  },
  {
    method: 'GET',
    path: '/posts',
    detail:
      'Posts between `startDate` and `endDate` (ISO 8601), with their channel and `state`.',
  },
  {
    method: 'DELETE',
    path: '/posts/:id',
    detail: 'Delete a post together with the rest of its group.',
  },
  {
    method: 'DELETE',
    path: '/posts/group/:group',
    detail: 'Delete every post of a group.',
  },
  {
    method: 'GET',
    path: '/find-slot/:id',
    detail: 'The next free time slot for a channel.',
  },
  {
    method: 'GET',
    path: '/media',
    detail: 'Your media library, paged with `?page=` and `?search=`.',
  },
  {
    method: 'GET',
    path: '/media/:id/status',
    detail: 'Whether an uploaded video has finished processing.',
  },
  {
    method: 'GET',
    path: '/groups',
    detail: 'Channel groups in the workspace.',
  },
  {
    method: 'GET',
    path: '/me',
    detail: 'The workspace the key belongs to.',
  },
];

const CREATE_POST = `curl -X POST ${API_BASE}/posts \\
  -H "Authorization: $POST0_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "schedule",
    "date": "2027-03-01T11:00:00Z",
    "shortLink": false,
    "tags": [],
    "posts": [
      {
        "integration": { "id": "<tiktok channel id>" },
        "value": [{
          "content": "Pad kra pao in 10 minutes",
          "image": [{ "id": "<media id>", "path": "<media path>" }]
        }],
        "settings": {}
      },
      {
        "integration": { "id": "<youtube channel id>" },
        "value": [{
          "content": "Pad kra pao in 10 minutes",
          "image": [{ "id": "<media id>", "path": "<media path>" }]
        }],
        "settings": { "title": "Pad kra pao in 10 minutes" }
      }
    ]
  }'`;

const POST_FIELDS = [
  '`type` is `draft`, `schedule` or `now`. `date` is when it goes out, in ISO 8601.',
  '`posts` has one entry per channel. `value` is the post itself; more than one entry becomes a thread or comments where the platform has them.',
  '`image` holds the media from `/upload` or `/upload-from-url`: one video, or several images for a carousel.',
  '`settings` carries what a platform needs, such as a YouTube `title` or TikTok privacy. Post0 checks each channel the same way the app does, and a `400` names the channel and what to fix.',
];

// @post0/cli is not on npm yet, so the page downloads the one-file CLI from GitHub.
const CLI = `curl -fsSLO https://raw.githubusercontent.com/KittichoteKamalapirat/post0/main/integrations/cli/bin/post0.mjs
node post0.mjs login <api-key>
node post0.mjs channels
node post0.mjs post "Pad kra pao in 10 minutes" \\
  --to <tiktok-id>,<instagram-id> \\
  --media ./pad-kra-pao.mp4 \\
  --at 2027-03-01T18:00:00+07:00`;

const CLI_COMMANDS = [
  '`login <api-key>` saves the key. `POST0_API_KEY` works too.',
  '`channels` lists channels and their ids.',
  '`upload <file-or-url>` uploads media and prints its id.',
  '`post <text> --to <ids>` with `--media` (repeat for a carousel), `--at <time>`, `--now` or `--draft`, and `--settings <json>` for platform settings.',
  '`posts --from <date> --until <date>` lists posts. `delete <post-id>` removes one.',
];

const N8N_STEPS = [
  'Self-hosted n8n: clone the Post0 repository, then run `npm install` and `npm run build` in `integrations/n8n`.',
  'In `~/.n8n/custom`, run `npm install <path to integrations/n8n>` and restart n8n. On n8n Cloud, call the REST API above from an HTTP Request node instead.',
  'Add a Post0 API credential with your API key.',
  'Add the Post0 node to a workflow: Post, Create picks channels from a list, takes the text and media URLs, and drafts, schedules or publishes.',
  'Channel and Media operations list channels and upload files or links for later steps.',
];

// Install guides for coding agents in the terminal. Install code and
// troubleshooting come from the /mcp/<slug> guides so the two never drift.
// videoId is a YouTube id; the video shows only once it is set.
const CLI_CLIENTS = [
  {
    id: 'codex',
    slug: 'codex',
    title: 'Codex CLI',
    install: 'Add the Post0 MCP server to `~/.codex/config.toml`:',
    signIn:
      'Run `codex mcp login post0`, sign in to Post0 in the browser and select Authorize.',
    apiKey:
      'For unattended runs, put a workspace API key in `POST0_API_KEY` and add `bearer_token_env_var = "POST0_API_KEY"` under `[mcp_servers.post0]`.',
    videoId: 'Acr7IRfKfIg' as string | undefined,
  },
  {
    id: 'claude-code',
    slug: 'claude-code',
    title: 'Claude Code',
    install: 'Add the Post0 MCP server from your terminal:',
    signIn:
      'Start Claude Code, run `/mcp`, pick post0, sign in to Post0 in the browser and select Authorize.',
    apiKey:
      'For scheduled jobs, add the server with your workspace API key as an `Authorization: Bearer` header instead of signing in.',
    videoId: 'bcAVmwSbo0o' as string | undefined,
  },
].map((client) => ({ ...client, guide: findPost0Assistant(client.slug)! }));

const FIRST_PROMPT = 'List my Post0 channels.';

const sectionTitle = 'mt-14 scroll-mt-24 text-3xl font-bold';
const linkClass =
  'font-semibold text-[#151515] underline underline-offset-4';

export default function Post0DevelopersPage() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd data={post0Graph(post0OrganizationSchema)} />
      <Post0SiteHeader />

      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm font-semibold text-[#625f58]">Developers</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight md:text-6xl">
            Post to every channel from your own code
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            The same publishing Post0 does in the app, as a REST API, a command
            line tool and an n8n node. Upload media once, send it to TikTok,
            Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest,
            and get each channel&apos;s result back.
          </p>

          <nav
            aria-label="On this page"
            className="mt-8 grid gap-3 sm:grid-cols-2"
          >
            {[
              { href: '#api', label: 'REST API', detail: 'API keys, endpoints' },
              { href: '#cli', label: 'CLI', detail: 'Post from the terminal' },
              { href: '#n8n', label: 'n8n', detail: 'Post from a workflow' },
              { href: '#codex', label: 'Codex CLI', detail: 'Install guide' },
              { href: '#claude-code', label: 'Claude Code', detail: 'Install guide' },
              { href: '/mcp', label: 'MCP', detail: 'Post from Claude or ChatGPT' },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-[12px] border border-[#e5dfd5] bg-white p-5 hover:border-[#151515]"
              >
                <span className="block font-semibold">{item.label}</span>
                <span className="mt-1 block text-sm text-[#625f58]">
                  {item.detail}
                </span>
              </Link>
            ))}
          </nav>

          <h2 id="api" className={sectionTitle}>
            REST API
          </h2>
          <ol className="mt-4 list-decimal space-y-2 ps-6 leading-7 text-[#625f58]">
            <li>
              Create an API key in Post0 under Settings, Agents &amp; API. API
              keys come with{' '}
              <Link href="/pricing" className={linkClass}>
                Post0 Pro
              </Link>
              .
            </li>
            <li>
              {withInlineCode(
                `Send it as the \`Authorization\` header, with no \`Bearer\` prefix, to \`${API_BASE}\`.`
              )}
            </li>
            <li>
              {withInlineCode(
                'Connect channels in the Post0 app first. `GET /integrations` then gives you their ids.'
              )}
            </li>
          </ol>
          <Post0CodeBlock
            label="List your channels"
            code={`curl ${API_BASE}/integrations \\\n  -H "Authorization: $POST0_API_KEY"`}
          />

          <h3 className="mt-10 text-xl font-semibold">Endpoints</h3>
          <div className="mt-4 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {ENDPOINTS.map((endpoint) => (
              <div
                key={`${endpoint.method} ${endpoint.path}`}
                className="grid gap-2 py-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-6"
              >
                <code className="text-sm font-semibold">
                  <span className="me-2 text-[#625f58]">{endpoint.method}</span>
                  {endpoint.path}
                </code>
                <p className="leading-7 text-[#625f58]">
                  {withInlineCode(endpoint.detail)}
                </p>
              </div>
            ))}
          </div>

          <h3 className="mt-10 text-xl font-semibold">Create a post</h3>
          <Post0CodeBlock label="Schedule to TikTok and YouTube" code={CREATE_POST} />
          <ul className="mt-6 list-disc space-y-3 ps-6 leading-7 text-[#625f58]">
            {POST_FIELDS.map((field) => (
              <li key={field}>{withInlineCode(field)}</li>
            ))}
          </ul>

          <h2 id="cli" className={sectionTitle}>
            CLI
          </h2>
          <p className="mt-4 leading-7 text-[#625f58]">
            {withInlineCode(
              'The Post0 CLI is one file that wraps the API, so a script, a cron job or a coding agent can post with one line. It needs Node.js 20 or newer.'
            )}
          </p>
          <Post0CodeBlock label="Terminal" code={CLI} />
          <ul className="mt-6 list-disc space-y-3 ps-6 leading-7 text-[#625f58]">
            {CLI_COMMANDS.map((command) => (
              <li key={command}>{withInlineCode(command)}</li>
            ))}
          </ul>

          <h2 id="n8n" className={sectionTitle}>
            n8n
          </h2>
          <p className="mt-4 leading-7 text-[#625f58]">
            Post when something happens: a new row in a sheet, an RSS item, a
            finished render.
          </p>
          <ol className="mt-4 list-decimal space-y-2 ps-6 leading-7 text-[#625f58]">
            {N8N_STEPS.map((step) => (
              <li key={step}>{withInlineCode(step)}</li>
            ))}
          </ol>

          {CLI_CLIENTS.map((client) => (
            <div key={client.id}>
              <h2 id={client.id} className={sectionTitle}>
                {client.title}
              </h2>
              <p className="mt-4 leading-7 text-[#625f58]">
                {withInlineCode(
                  `${client.title} can post for you through the Post0 MCP server: ask it to schedule \`./video.mp4\` and it uploads the file and creates the post.`
                )}
              </p>
              {client.videoId && (
                <div className="mt-6 aspect-video overflow-hidden rounded-[16px] border border-[#e5dfd5] bg-black">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${client.videoId}`}
                    title={`Set up Post0 in ${client.title}`}
                    allow="encrypted-media; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                    className="h-full w-full"
                  />
                </div>
              )}
              <h3 className="mt-8 text-xl font-semibold">1. Install</h3>
              <p className="mt-2 leading-7 text-[#625f58]">
                {withInlineCode(client.install)}
              </p>
              {client.guide.code && (
                <Post0CodeBlock
                  label={client.guide.codeLabel ?? 'Terminal'}
                  code={client.guide.code}
                />
              )}
              <h3 className="mt-8 text-xl font-semibold">2. Sign in</h3>
              <p className="mt-2 leading-7 text-[#625f58]">
                {withInlineCode(client.signIn)}{' '}
                {withInlineCode(client.apiKey)}
              </p>
              <h3 className="mt-8 text-xl font-semibold">3. Test it</h3>
              <p className="mt-2 leading-7 text-[#625f58]">
                Ask it:
              </p>
              <Post0CodeBlock label="Prompt" code={FIRST_PROMPT} />
              <p className="mt-4 leading-7 text-[#625f58]">
                It should list your connected channels. Then try:
              </p>
              <ul className="mt-2 list-disc space-y-2 ps-6 leading-7 text-[#625f58]">
                {client.guide.prompts.slice(0, 2).map((prompt) => (
                  <li key={prompt}>{withInlineCode(prompt)}</li>
                ))}
              </ul>
              <h3 className="mt-8 text-xl font-semibold">Troubleshooting</h3>
              <dl className="mt-2 space-y-4 leading-7">
                {client.guide.troubleshooting.map((item) => (
                  <div key={item.problem}>
                    <dt className="font-semibold">{item.problem}</dt>
                    <dd className="text-[#625f58]">
                      {withInlineCode(item.fix)}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-6 leading-7 text-[#625f58]">
                <Link href={`/mcp/${client.slug}`} className={linkClass}>
                  Full {client.guide.name} guide
                </Link>
              </p>
            </div>
          ))}

          <h2 className={sectionTitle}>AI assistants</h2>
          <p className="mt-4 leading-7 text-[#625f58]">
            Post0 also has an MCP server for Claude, ChatGPT, Codex and Cursor.
            It signs in with OAuth, so there is no key to copy.{' '}
            <Link href="/mcp" className={linkClass}>
              Set up MCP
            </Link>
            .
          </p>

          <h2 className={sectionTitle}>Open source</h2>
          <p className="mt-4 leading-7 text-[#625f58]">
            Post0 is open source under the AGPL. Read the API code, the CLI and
            the n8n node, or host Post0 yourself and point them at your own
            URL, on{' '}
            <a href={POST0_SITE.sourceUrl} className={linkClass}>
              GitHub
            </a>
            . Questions go to{' '}
            <a href={`mailto:${POST0_SITE.email}`} className={linkClass}>
              {POST0_SITE.email}
            </a>
            .
          </p>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
