import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import {
  ASSISTANTS_CHECKED_ON,
  POST0_ASSISTANTS,
  findPost0Assistant,
} from '@post0/frontend/components/post0-site/post0-assistants';
import {
  Post0CodeBlock,
  Post0McpUrlBox,
  Post0SetupSteps,
  withInlineCode,
} from '@post0/frontend/components/post0-site/post0-mcp-setup';
import { POST0_FREE } from '@post0/frontend/components/post0-site/post0-site.config';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return POST0_ASSISTANTS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = findPost0Assistant((await params).slug);
  if (!item) return {};
  return post0PageMetadata({
    title: item.title,
    description: item.description,
    path: `/mcp/${item.slug}`,
  });
}

export default async function Post0AssistantGuidePage({ params }: Params) {
  const item = findPost0Assistant((await params).slug);
  if (!item) notFound();

  const others = POST0_ASSISTANTS.filter((other) => other.slug !== item.slug);

  return (
    <Post0Article
      path={`/mcp/${item.slug}`}
      section={{ label: 'AI assistants', path: '/mcp' }}
      title={item.title}
      description={item.description}
      answer={<p>{item.answer}</p>}
      answerText={item.answer}
      updatedOn={ASSISTANTS_CHECKED_ON}
      faq={item.faq}
      cta={{
        title: `Post from ${item.name} today`,
        body: `Connect Post0 to ${item.name} in a minute. Your first ${POST0_FREE.videosPerMonth} videos each month are free.`,
      }}
    >
      <H2>Set up Post0 in {item.name}</H2>
      <Post0McpUrlBox />
      <Post0SetupSteps
        steps={item.steps}
        codeLabel={item.codeLabel}
        code={item.code}
      />
      <P>
        Connect your TikTok, Instagram, YouTube and other accounts in the Post0
        app first. {item.name} can only post to channels already connected
        there.
      </P>

      {item.agentPrompt && (
        <>
          <H2>Or let {item.name} set it up</H2>
          <P>Paste this into {item.name} and it does the setup for you:</P>
          <Post0CodeBlock label="Prompt" code={item.agentPrompt} />
        </>
      )}

      <H2>Things to ask {item.name}</H2>
      <UL items={item.prompts.map((prompt) => `“${prompt}”`)} />

      <H2>If something goes wrong</H2>
      <UL
        items={item.troubleshooting.map((entry) => (
          <span key={entry.problem}>
            <strong className="text-[#151515]">{entry.problem}.</strong>{' '}
            {withInlineCode(entry.fix)}
          </span>
        ))}
      />

      <H2>Other assistants</H2>
      <P>
        Post0 works the same way in{' '}
        {others.map((other, index) => (
          <span key={other.slug}>
            {index > 0 && (index === others.length - 1 ? ' and ' : ', ')}
            <A href={`/mcp/${other.slug}`}>{other.name}</A>
          </span>
        ))}
        . See <A href="/mcp">all MCP tools and limits</A>.
      </P>
    </Post0Article>
  );
}
