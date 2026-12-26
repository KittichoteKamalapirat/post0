import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  Table,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { POST0_OVERVIEW } from '@post0/frontend/components/post0-site/post0-comparisons';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import {
  POST0_FREE,
  POST0_LIMITS,
  POST0_PRO_PLANS,
} from '@post0/frontend/components/post0-site/post0-site.config';

const guide = POST0_GUIDES.find(
  (item) => item.slug === 'how-much-does-a-social-media-scheduler-cost'
)!;
const path = `/guides/${guide.slug}`;
const description =
  'What Buffer, Publer, Metricool, Later, Hootsuite and five more schedulers really cost for 1, 3 and 10 accounts, checked on each company’s own pricing page.';

export const metadata: Metadata = post0PageMetadata({
  title: guide.title,
  description,
  path,
});

const [monthly] = POST0_PRO_PLANS;
const freeVideos = `${POST0_FREE.videosPerMonth} videos a month`;

// US prices for one person, from each company's own pricing page on
// guide.updatedOn. Each pair is [paid monthly, paid yearly], both per month,
// for the cheapest paid plan that fits 1, 3 and 10 accounts. Cheapest for ten
// accounts first. `note` says which plan the numbers are for.
type Price = [number, number];
const TOOLS: {
  name: string;
  href?: string;
  prices: [Price, Price, Price];
  note: string;
}[] = [
  {
    name: 'Post0',
    href: '/pricing',
    prices: [
      [monthly.priceValue, POST0_OVERVIEW.paidFromUsd],
      [monthly.priceValue, POST0_OVERVIEW.paidFromUsd],
      [monthly.priceValue, POST0_OVERVIEW.paidFromUsd],
    ],
    note: 'Pro: one flat price, unlimited accounts',
  },
  {
    name: 'Metricool',
    href: '/compare/metricool',
    prices: [
      [25, 20],
      [25, 20],
      [25, 20],
    ],
    note: 'Starter: 5 brands, one account per network in each; X is $10 more per account',
  },
  {
    name: 'Publer',
    href: '/compare/publer',
    prices: [
      [5, 4],
      [12, 9.6],
      [36, 28.8],
    ],
    note: 'Professional: priced per account',
  },
  {
    name: 'Post Bridge',
    href: '/compare/post-bridge',
    prices: [
      [39, 32.5],
      [39, 32.5],
      [39, 32.5],
    ],
    note: 'Marketer: up to 15 accounts',
  },
  {
    name: 'Postiz',
    href: '/compare/postiz',
    prices: [
      [29, 23],
      [29, 23],
      [39, 31],
    ],
    note: 'Standard up to 5 accounts, then Team up to 10',
  },
  {
    name: 'SocialPilot',
    prices: [
      [30, 25.5],
      [30, 25.5],
      [42, 37.5],
    ],
    note: 'Essentials: 7 accounts, then $4 for each extra one',
  },
  {
    name: 'Later',
    href: '/compare/later',
    prices: [
      [25, 18.75],
      [25, 18.75],
      [50, 37.5],
    ],
    note: 'Starter: one account per network; Growth: two per network',
  },
  {
    name: 'OneUp',
    href: '/compare/oneup',
    prices: [
      [25, 15],
      [25, 15],
      [50, 40],
    ],
    note: 'Basic: 5 accounts, then $5 for each extra one',
  },
  {
    name: 'Buffer',
    href: '/compare/buffer',
    prices: [
      [6, 5],
      [18, 15],
      [60, 50],
    ],
    note: 'Essentials: priced per account',
  },
  {
    name: 'Hootsuite',
    href: '/compare/hootsuite',
    prices: [
      [99, 69],
      [99, 69],
      [149, 99],
    ],
    note: 'Essentials up to 5 accounts, then Standard up to 10, per user',
  },
];

const usd = (value: number) =>
  `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

const priceCell = ([paidMonthly, paidYearly]: Price) => (
  <span className="tabular-nums">
    <span className="block text-base font-semibold text-[#151515]">
      {usd(paidMonthly)}
    </span>
    <span className="block whitespace-nowrap text-xs text-[#78716c]">
      {usd(paidYearly)} if paid yearly
    </span>
  </span>
);

const answerText =
  'Most social media schedulers cost $5 to $39 a month for one to three accounts, and $15 to $60 a month for ten. Several are free if you only post a little, and team suites such as Hootsuite start at $99 a month. What moves the price most is whether the tool charges per account, per user or one flat fee.';

const faq = [
  {
    question: 'What is the cheapest social media scheduler?',
    answer: `If you post a little, a free plan is cheapest: Buffer, Publer, Metricool and Post0 all have one. Among the paid plans we checked, Publer is cheapest for one account ($5 a month) and for three accounts paid monthly ($12). Post0 Pro is cheapest for ten accounts, at ${monthly.price} a month for unlimited accounts.`,
  },
  {
    question: 'How much does Buffer cost?',
    answer:
      'Buffer is free for 3 channels with 10 scheduled posts each. Essentials is $6 per channel a month, or $5 paid yearly, so three channels cost $18 a month and ten cost $60. The Team plan is $12 per channel a month.',
  },
  {
    question: 'How much does Hootsuite cost?',
    answer:
      'Hootsuite Essentials is $99 a month, or $69 a month paid yearly, for one user and 5 accounts. Standard is $149 per user a month ($99 paid yearly) for 10 accounts. There is a 14-day trial and no free plan.',
  },
  {
    question: 'Can I schedule social media posts for free?',
    answer: `Yes. Buffer is free for 3 channels, Publer for 3 accounts (not X), Metricool for one brand and 20 posts a month, and Post0 for ${freeVideos} on unlimited accounts. TikTok, Instagram, Facebook and YouTube also have their own free scheduling, one platform at a time.`,
  },
  {
    question: 'Is it cheaper to pay yearly?',
    answer:
      'Per month, yes: the ten tools here take about 15% to 44% off the plan price when you pay for a year. You pay the whole year up front, so pay monthly until you know you will keep using the tool.',
  },
];

export default function SchedulerCostGuide() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Guides', path: '/guides' }}
      title={guide.title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={guide.updatedOn}
      faq={faq}
      sources={[
        { label: 'Buffer pricing', url: 'https://buffer.com/pricing' },
        { label: 'Publer pricing', url: 'https://publer.com/pricing' },
        { label: 'Metricool pricing', url: 'https://metricool.com/pricing/' },
        {
          label: 'Metricool: the X add-on',
          url: 'https://help.metricool.com/your-guide-to-the-x-twitter-add-on-wt5wy',
        },
        { label: 'Later pricing', url: 'https://later.com/pricing/' },
        { label: 'OneUp pricing', url: 'https://www.oneupapp.io/price' },
        {
          label: 'SocialPilot pricing',
          url: 'https://www.socialpilot.co/socialpilot-pricing.md',
        },
        { label: 'Postiz pricing', url: 'https://postiz.com/pricing' },
        {
          label: 'Post Bridge pricing',
          url: 'https://www.post-bridge.com/pricing',
        },
        { label: 'Hootsuite plans', url: 'https://www.hootsuite.com/plans' },
      ]}
    >
      <H2 id="prices">Real prices for 1, 3 and 10 accounts</H2>
      <P>
        An account is one profile on one platform, so TikTok, Instagram and
        YouTube make three. These are prices per month for one person, on the
        cheapest paid plan that fits.
      </P>
      <Table
        caption={`US prices before tax, from each company’s own pricing page, checked ${guide.updatedOn}. Cheapest for 10 accounts first.`}
        head={['Tool', '1 account', '3 accounts', '10 accounts', 'Plan']}
        rows={TOOLS.map((tool) => [
          tool.href ? (
            <A key={tool.name} href={tool.href}>
              {tool.name}
            </A>
          ) : (
            tool.name
          ),
          ...tool.prices.map(priceCell),
          tool.note,
        ])}
      />
      <P>
        We make Post0, so check the numbers yourself; every source is linked at
        the end. Post0 is not the cheapest paid plan for one account: Publer and
        Buffer are. A flat price starts to win at around three or four accounts.
        Post0 also does less than most of these tools. It publishes and
        schedules, with no shared inbox, approvals or client reports.
      </P>

      <H2 id="free">What you can get for free</H2>
      <Table
        head={['Tool', 'Free plan', 'Main limit']}
        rows={[
          ['Post0', `${freeVideos}, unlimited accounts`, 'Number of videos'],
          ['Buffer', '3 accounts', '10 scheduled posts per account at a time'],
          [
            'Publer',
            '3 accounts, not X',
            '10 scheduled posts per account at a time',
          ],
          [
            'Metricool',
            '1 brand, not LinkedIn or X',
            '20 scheduled posts a month',
          ],
          ['Postiz', 'Free if you host it yourself', 'You run the server'],
        ]}
      />
      <P>
        Later, OneUp, SocialPilot, Post Bridge and Hootsuite have a free trial
        but no free plan.
      </P>

      <H2 id="price-up">What pushes the price up</H2>
      <UL
        items={[
          <>
            <strong>More accounts.</strong> Buffer goes from $6 to $60 a month
            between one account and ten. Flat plans stay the same.
          </>,
          <>
            <strong>More people.</strong> Hootsuite Standard is $149 per user,
            so a team of three pays $447 a month. SocialPilot and Later (from
            its Growth plan) add $5 a month for each extra person.
          </>,
          <>
            <strong>Approvals.</strong> Letting someone check posts before they
            go out usually needs a higher plan. On Buffer that doubles the
            price, from $6 to $12 per account.
          </>,
          <>
            <strong>An inbox and reports.</strong> SocialPilot adds its inbox
            and analytics on the $50 plan, and Later adds its inbox on the $50
            plan.
          </>,
          <>
            <strong>Several accounts on one platform.</strong> Later Starter and
            each Metricool brand hold one account per platform. A second
            Instagram account needs a bigger plan on Later and a second brand on
            Metricool.
          </>,
        ]}
      />

      <H2 id="forget">What people forget to budget for</H2>
      <UL
        items={[
          <>
            <strong>The big number is often the yearly price.</strong> Hootsuite
            shows $69 a month, which means paying $828 up front. Month to month
            it is $99.
          </>,
          <>
            <strong>X can cost extra.</strong> Metricool charges $10 a month for
            each X account. OneUp needs an add-on to post links to X.
          </>,
          <>
            <strong>Post limits on paid plans.</strong> Later Starter stops at
            30 posts per account a month, and OneUp Basic at 300 scheduled
            posts.
          </>,
          <>
            <strong>Tax.</strong> Later, Hootsuite and Publer all say their
            prices do not include it.
          </>,
          <>
            <strong>Making the posts.</strong> A scheduler sends out what you
            already have. Filming, editing and design tools are a separate cost
            and usually a bigger one.
          </>,
        ]}
      />

      <H2 id="country">Prices outside the US</H2>
      <P>
        Some tools set a different price for each region. SocialPilot Essentials
        is $30 a month in the US, €29 in Europe, £24 in the UK and A$47 in
        Australia. Metricool Starter is $25 or €20 a month. Post0 Pro is sold
        through the App Store, which shows the price in your own currency.
      </P>

      <H2 id="choose">Which one should you pay for?</H2>
      <UL
        items={[
          <>
            <strong>You post a few times a month:</strong> stay on a free plan.
          </>,
          <>
            <strong>You have one or two accounts and post often:</strong> Publer
            or Buffer, for $5 to $12 a month.
          </>,
          <>
            <strong>You post short video to three or more accounts:</strong> a
            flat price such as Post0 Pro, {monthly.price} a month. One video can
            go to up to {POST0_LIMITS.destinationsPerBatch} accounts at once.
          </>,
          <>
            <strong>You want analytics for your own brand:</strong> Metricool,
            from $25 a month.
          </>,
          <>
            <strong>You work in a team or for clients:</strong> SocialPilot
            Standard at $50 a month covers 15 accounts and 3 people. Hootsuite
            costs more and does more.
          </>,
        ]}
      />
      <P>
        Still not sure? Answer a few questions in the{' '}
        <A href="/tools/social-media-scheduler-quiz">scheduler quiz</A>, or read
        the <A href="/compare">side-by-side comparisons</A>.
      </P>
    </Post0Article>
  );
}
