import Link from 'next/link';
import type { Metadata } from 'next';
import { A } from '@post0/frontend/components/post0-site/post0-article';
import {
  Post0JsonLd,
  post0PrimaryButton,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_FREE,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0FaqPageSchema,
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import { SiteCheck } from '@post0/frontend/components/post0-site/site-check';

const path = '/tools/ai-readiness-checker';
const title = 'AI Readiness Checker: Can AI Read Your Website? (Free)';
const description =
  'Enter your website to see if ChatGPT, Claude, Perplexity and Google AI can read it, what text they find and what to fix. Free, no signup.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const parts = [
  {
    title: 'Can AI get in?',
    points: 51,
    body: 'We read your robots.txt for the crawlers behind five AI assistants, visit your page in their name, and look for a noindex mark, a sitemap and an official address on another site.',
  },
  {
    title: 'Can AI read it?',
    points: 49,
    body: 'We open the page without running JavaScript, as most AI crawlers do, and look for real text, a title, a description, one main heading and structured data.',
  },
];

const faq = [
  {
    question: 'Will a high score make ChatGPT recommend me?',
    answer:
      'No. It means AI assistants can open and read your page. Whether they recommend you depends on what your site says and what others say about you.',
  },
  {
    question: 'Do I need an llms.txt file?',
    answer:
      'Most sites do not. Google says its search ignores the file. It can help if developers read your docs with coding agents, so we show it but do not score it.',
  },
  {
    question: 'Can I block AI training and still show up in answers?',
    answer:
      'Yes. OpenAI, Anthropic and Google use separate names for training and for search. Block GPTBot, ClaudeBot and Google-Extended, and keep OAI-SearchBot, Claude-SearchBot and Googlebot allowed.',
  },
  {
    question: 'Why does my site look empty here when it works in my browser?',
    answer:
      'Your browser runs JavaScript and most AI crawlers do not. If your text only appears after a script runs, they get an empty page. Send the text in the HTML itself.',
  },
  {
    question: 'What do you keep about my site?',
    answer:
      'We read public pages only, and keep the result for two minutes so that a second check is quick.',
  },
];

const sources = [
  {
    label: 'OpenAI crawlers',
    url: 'https://developers.openai.com/api/docs/bots',
  },
  {
    label: 'Anthropic crawlers',
    url: 'https://support.claude.com/en/articles/8896518',
  },
  {
    label: 'Perplexity crawlers',
    url: 'https://docs.perplexity.ai/docs/resources/perplexity-crawlers',
  },
  {
    label: 'Google on AI features',
    url: 'https://developers.google.com/search/docs/fundamentals/ai-optimization-guide',
  },
  {
    label: 'Vercel on crawlers and JavaScript',
    url: 'https://vercel.com/blog/the-rise-of-the-ai-crawler',
  },
];

const schema = post0Graph(
  post0OrganizationSchema,
  {
    '@type': 'WebApplication',
    name: 'AI readiness checker',
    url: `${POST0_SITE.url}${path}`,
    description,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@id': `${POST0_SITE.url}/#organization` },
  },
  post0FaqPageSchema(faq)
);

export default async function AiReadinessCheckerPage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string | string[] }>;
}) {
  const { site } = await searchParams;
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-post0-ink">
      <Post0JsonLd data={schema} />
      <Post0SiteHeader />
      <SiteCheck
        initialSite={typeof site === 'string' ? site.slice(0, 500) : ''}
      />

      <section className="border-t border-post0-line px-6 py-[72px] md:px-12">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-[28px] font-[700] tracking-[-0.02em]">
            What we check
          </h2>
          <p className="mt-[12px] max-w-[620px] text-[17px] leading-[1.55] text-post0-muted">
            Ten things that decide whether AI can use your page. Four of them
            carry 80 of the 100 points: AI is allowed in, your server answers,
            the page is not hidden from search, and the text is there without
            JavaScript.
          </p>
          <div className="mt-[32px] grid gap-[36px] md:grid-cols-2 md:gap-[48px]">
            {parts.map((part) => (
              <div key={part.title}>
                <h3 className="text-[17px] font-[600]">{part.title}</h3>
                <p className="mt-[8px] text-[15px] leading-[1.6] text-post0-muted">
                  {part.body}
                </p>
                <p className="mt-[8px] text-[14px] text-post0-muted">
                  {part.points} points
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-post0-line px-6 py-[72px] md:px-12">
        <div className="mx-auto grid max-w-6xl gap-[32px] lg:grid-cols-[1fr_2fr] lg:gap-[72px]">
          <h2 className="text-[28px] font-[700] tracking-[-0.02em]">
            Questions
          </h2>
          <div>
            <dl className="space-y-[32px]">
              {faq.map((item) => (
                <div key={item.question}>
                  <dt className="text-[17px] font-[600]">{item.question}</dt>
                  <dd className="mt-[8px] text-[15px] leading-[1.6] text-post0-muted">
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-[40px] text-[14px] leading-[1.8] text-post0-muted">
              Sources:{' '}
              {sources.map((source, index) => (
                <span key={source.url}>
                  {!!index && ', '}
                  <A href={source.url}>{source.label}</A>
                </span>
              ))}
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-post0-line px-6 py-[88px] text-center md:px-12">
        <h2 className="mx-auto max-w-[560px] text-[32px] font-[700] leading-[1.15] tracking-[-0.02em] md:text-[40px]">
          Now give people something to find.
        </h2>
        <p className="mx-auto mt-[16px] max-w-[480px] text-[17px] leading-[1.55] text-post0-muted">
          {POST0_SITE.name} posts one video to TikTok, Instagram, YouTube and
          more. Your first {POST0_FREE.videosPerMonth} videos each month are
          free.
        </p>
        <Link href="/auth" className={`mt-[28px] ${post0PrimaryButton}`}>
          Try Post0 free
        </Link>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
