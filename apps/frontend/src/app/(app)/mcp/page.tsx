import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  POST0_ASSISTANTS,
  POST0_MCP_SEO_TOOLS,
  POST0_MCP_TOOLS,
  type Post0Assistant,
} from '@post0/frontend/components/post0-site/post0-assistants';
import {
  Post0AssistantLogos,
  Post0McpUrlBox,
  Post0SetupSteps,
  withInlineCode,
} from '@post0/frontend/components/post0-site/post0-mcp-setup';
import {
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import { seoOpenToAll } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';

export const metadata: Metadata = post0PageMetadata({
  title: 'Post0 MCP: Post from Claude, ChatGPT, Codex and Cursor',
  description:
    'Connect Post0 to Claude, ChatGPT, Codex, Cursor or any MCP client with one URL. Sign in with your Post0 account, then draft, schedule or publish posts from chat.',
  path: '/mcp',
});

// The assistants with their own guide, then a catch-all for other clients.
// A slug means the assistant has its own guide page.
const SETUP: (Pick<
  Post0Assistant,
  'name' | 'client' | 'steps' | 'codeLabel' | 'code'
> & { slug?: string })[] = [
  ...POST0_ASSISTANTS,
  {
    name: 'MCP client',
    client: 'Any other MCP client',
    steps: [
      'Add a remote (streamable HTTP) server with the URL above. Post0 supports OAuth 2.1 with PKCE and dynamic client registration, so the client registers itself and you only sign in.',
    ],
  },
];

const limits = (seo: boolean) => [
  'Media is a public https link, or a local file the assistant uploads with `createPost0UploadUrl`. Images are JPEG, PNG or WebP up to 10 MB, and videos are MP4 up to 1 GB.',
  'A post has one video or up to 35 images.',
  seo
    ? 'The photo, upload, insights, Inspiration and SEO tools are on the public URL above. The ChatGPT app keeps its reviewed tool set for now, which has no SEO tools.'
    : 'The photo, upload, insights and Inspiration tools are on the public URL above. The ChatGPT app keeps its reviewed tool set for now.',
  'Channels are connected in the Post0 app, not through MCP.',
  'The assistant can only reach the workspace you signed in to. You can see and revoke connected apps in Settings, Apps.',
];

export default function Post0McpPage() {
  // the page knows no workspace, so it speaks of SEO only when every one has it
  const seo = seoOpenToAll() && process.env.POST0_SEO_MCP_ENABLED === 'true';
  const tools = seo
    ? [...POST0_MCP_TOOLS, ...POST0_MCP_SEO_TOOLS]
    : POST0_MCP_TOOLS;

  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd data={post0Graph(post0OrganizationSchema)} />
      <Post0SiteHeader />

      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <Post0AssistantLogos className="mb-8" />
          <h1 className="text-4xl font-bold leading-tight md:text-6xl">
            Use Post0 from your AI assistant
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            Post0 has an MCP server, so Claude, ChatGPT, Codex, Cursor and other
            MCP clients can draft, schedule and publish posts to your connected
            channels. Add one URL, sign in with your Post0 account, and you are
            done. There is no API key or app to create.
          </p>

          <Post0McpUrlBox />

          <h2 className="mt-12 text-3xl font-bold">Set it up</h2>
          <div className="mt-6 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {SETUP.map((item) => (
              <section key={item.client} className="py-6">
                <h3 className="text-xl font-semibold">{item.client}</h3>
                <Post0SetupSteps
                  steps={item.steps}
                  codeLabel={item.codeLabel}
                  code={item.code}
                />
                {item.slug && (
                  <Link
                    href={`/mcp/${item.slug}`}
                    className="mt-4 inline-block font-semibold text-[#151515] underline underline-offset-4"
                  >
                    Full {item.name} guide, with example prompts
                  </Link>
                )}
              </section>
            ))}
          </div>

          <h2 className="mt-12 text-3xl font-bold">Tools</h2>
          <div className="mt-6 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {tools.map((tool) => (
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
            {limits(seo).map((limit) => (
              <li key={limit}>{withInlineCode(limit)}</li>
            ))}
          </ul>

          <p className="mt-10 text-[#625f58]">
            Still choosing? See{' '}
            <Link
              href="/guides/post-videos-from-chatgpt-or-claude"
              className="font-semibold text-[#151515] underline underline-offset-4"
            >
              five apps that post from ChatGPT and Claude, compared
            </Link>
            .
          </p>

          <p className="mt-4 text-[#625f58]">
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
