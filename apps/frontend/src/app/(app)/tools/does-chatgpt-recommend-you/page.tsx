import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { A } from '@post0/frontend/components/post0-site/post0-article';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0FaqPageSchema,
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import { AiRecommend } from '@post0/frontend/components/post0-site/ai-recommend';
import { aiRecommendBrand } from '@post0/nestjs-libraries/dtos/ai-recommend/ai.recommend.dto';
import { seoOpenToAll } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';

const path = '/tools/does-chatgpt-recommend-you';
const title = 'Does ChatGPT Recommend You? Free AI Answer Check';
const description =
  'Enter your website and one question a buyer would ask. See if ChatGPT names you, which brands it names instead and which sites it read. Free, no signup.';

type Props = {
  searchParams: Promise<{ id?: string | string[]; brand?: string | string[] }>;
};

// The 404 is decided here too, so it does not carry this page's title. One
// visitor's result is not a page for search engines
export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  if (process.env.POST0_AI_RECOMMEND_ENABLED !== 'true') {
    notFound();
  }
  const { id, brand } = await searchParams;
  return {
    ...post0PageMetadata({ title, description, path }),
    ...(id !== undefined || brand !== undefined
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

const parts = [
  {
    title: 'We ask your question',
    body: 'We send it from the United States, in English. ChatGPT may search the web for your question. It is told nothing about you.',
  },
  {
    title: 'We look for you',
    body: 'We look for your brand name and your web address in the answer and in the sites it lists as sources.',
  },
  {
    title: 'We show who got in',
    body: 'You see the brands it named, in order, the sites it read, and the start of the answer.',
  },
];

const faq = [
  {
    question: 'Why did ChatGPT not name me?',
    answer:
      'It often builds its answer from pages it finds on the web. If those pages do not mention you, it may not either. The list of sites it read shows where to start.',
  },
  {
    question: 'Will I get the same answer again?',
    answer:
      'Not always. Answers change between runs, between people and over time. One check is a single snapshot. Asking the same question every week shows the pattern.',
  },
  {
    question: 'Can I make ChatGPT recommend me?',
    answer:
      'Not directly. Let AI read your site, say plainly what you sell and who it is for, and earn mentions on the sites it reads.',
  },
  {
    question: 'What do you keep?',
    answer:
      'We keep your website, your question and the answer for one day to show you the result. We send the question to DataForSEO, which asks ChatGPT for us, and the answer to OpenAI, which lists the brands in it. What you type can also appear in our error logs. Do not put anything private in your question.',
  },
];

const schema = post0Graph(
  post0OrganizationSchema,
  {
    '@type': 'WebApplication',
    name: 'Does ChatGPT recommend you?',
    url: `${POST0_SITE.url}${path}`,
    description,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@id': `${POST0_SITE.url}/#organization` },
  },
  post0FaqPageSchema(faq)
);

export default async function DoesChatGptRecommendYouPage({
  searchParams,
}: Props) {
  if (process.env.POST0_AI_RECOMMEND_ENABLED !== 'true') {
    notFound();
  }
  const { id, brand } = await searchParams;
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-post0-ink">
      <Post0JsonLd data={schema} />
      <Post0SiteHeader />
      <AiRecommend
        initialId={
          typeof id === 'string' && /^[a-f0-9]{32}$/.test(id) ? id : ''
        }
        initialBrand={aiRecommendBrand(typeof brand === 'string' ? brand : '')}
        weekly={seoOpenToAll()}
      >
        <section className="border-t border-post0-line px-6 py-[72px] md:px-12">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-[28px] font-[700] tracking-[-0.02em]">
              How it works
            </h2>
            <div className="mt-[32px] grid gap-[36px] md:grid-cols-3 md:gap-[48px]">
              {parts.map((part) => (
                <div key={part.title}>
                  <h3 className="text-[17px] font-[600]">{part.title}</h3>
                  <p className="mt-[8px] text-[15px] leading-[1.6] text-post0-muted">
                    {part.body}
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
                Check that AI can read your site with the free{' '}
                <A href="/tools/ai-readiness-checker">AI readiness checker</A>.
              </p>
            </div>
          </div>
        </section>
      </AiRecommend>
      <Post0SiteFooter />
    </main>
  );
}
