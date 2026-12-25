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
  POST0_PRO_PLANS,
} from '@post0/frontend/components/post0-site/post0-site.config';

const guide = POST0_GUIDES.find(
  (item) => item.slug === 'post-videos-from-chatgpt-or-claude'
)!;
const path = `/guides/${guide.slug}`;
const description =
  'ChatGPT and Claude can post to TikTok, Instagram and YouTube through a connected app. Five apps compared on free plan, price and how they get your video.';

export const metadata: Metadata = post0PageMetadata({
  title: guide.title,
  description,
  path,
});

const [monthly] = POST0_PRO_PLANS;
const freeVideos = `${POST0_FREE.videosPerMonth} videos a month`;

// Facts from each company's own pricing, help or assistant page, checked on
// guide.updatedOn and linked in `sources` below. `file` is how the assistant
// gets a video from your computer or phone.
const APPS: {
  name: string;
  href: string;
  free: string;
  paidFrom: string;
  file: string;
}[] = [
  {
    name: 'Post0',
    href: '/mcp',
    free: `${freeVideos}, unlimited accounts`,
    paidFrom: POST0_OVERVIEW.paidFrom,
    file: 'Attach it in ChatGPT. In Claude, drop it in the upload box that opens. Up to 1 GB.',
  },
  {
    name: 'Buffer',
    href: '/compare/buffer',
    free: '3 accounts, 10 scheduled posts each',
    paidFrom: '$6 per account/month ($5 billed yearly)',
    file: 'Attach it in Claude if you added Buffer from Claude’s directory, up to 100 MB. Larger files need a public link.',
  },
  {
    name: 'Metricool',
    href: '/compare/metricool',
    free: '1 brand, 20 posts a month, not LinkedIn or X',
    paidFrom: '$25/month ($20 billed yearly)',
    file: 'Attach it in ChatGPT. Claude needs a direct link to the file.',
  },
  {
    name: 'Upload-Post',
    href: '/compare/upload-post',
    free: '10 uploads a month, not TikTok',
    paidFrom: '$24/month ($16 billed yearly)',
    file: 'In ChatGPT, a file picker opens in the chat.',
  },
  {
    name: 'Socialync',
    href: '/compare/socialync',
    free: '3 posts a month, 5 accounts, not X',
    paidFrom: '$20/month for 5 accounts',
    file: 'Upload it in Socialync first, or give a public link.',
  },
];

const answerText =
  'ChatGPT and Claude cannot post to TikTok, Instagram or YouTube by themselves. You connect an app that can, such as Post0, Buffer, Metricool, Upload-Post or Socialync, then ask in the chat. All five have a free plan. They differ most in how much the free plan lets you post and in how the assistant gets your video file.';

const faq = [
  {
    question:
      'Which app posts one video to TikTok, Reels and Shorts from ChatGPT?',
    answer: `Post0, Metricool, Upload-Post, Socialync and Buffer can all do it. Post0 is built for this one job: attach the video in ChatGPT, name the channels, and it checks each platform’s settings before it posts. It is free for ${freeVideos}, TikTok included.`,
  },
  {
    question: 'Is there a free MCP server that lets Claude publish videos?',
    answer: `Yes. Post0, Buffer, Metricool, Upload-Post and Socialync all include their MCP server on the free plan. Post0’s free plan covers ${freeVideos} on unlimited accounts. Upload-Post’s free plan leaves out TikTok.`,
  },
  {
    question: 'Can I schedule posts from ChatGPT, or only post right away?',
    answer:
      'All five apps can schedule. Say the day, the time and your time zone. With Post0 you can also save a draft and check it in the app first.',
  },
  {
    question: 'Is it safe to connect my accounts?',
    answer:
      'You connect each social account inside the posting app with the platform’s own sign-in, so the assistant never sees your passwords. Read the post before you confirm it, and remove the connection if you stop using it.',
  },
];

export default function PostFromAssistantsGuide() {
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
        { label: 'Buffer MCP server', url: 'https://buffer.com/mcp' },
        {
          label: 'Buffer: uploading media from Claude',
          url: 'https://developers.buffer.com/guides/integrations/claude.html',
        },
        { label: 'Metricool pricing', url: 'https://metricool.com/pricing/' },
        {
          label: 'Metricool: scheduling through MCP',
          url: 'https://help.metricool.com/how-to-schedule-a-post-at-different-times-on-each-network-using-metricools-mcp-8tmhd',
        },
        {
          label: 'Upload-Post pricing',
          url: 'https://www.upload-post.com/pricing/',
        },
        {
          label: 'Upload-Post in ChatGPT',
          url: 'https://www.upload-post.com/chatgpt-social-media/',
        },
        {
          label: 'Socialync pricing',
          url: 'https://www.socialync.io/pricing',
        },
        {
          label: 'Socialync in ChatGPT',
          url: 'https://www.socialync.io/post-to-social-media-with-chatgpt',
        },
      ]}
    >
      <H2 id="compare">Five apps compared</H2>
      <Table
        caption={`US prices before tax, from each company’s own pages, checked ${guide.updatedOn}.`}
        head={['App', 'Free plan', 'Paid from', 'How it gets your video']}
        rows={APPS.map((app) => [
          <A key={app.name} href={app.href}>
            {app.name}
          </A>,
          app.free,
          app.paidFrom,
          app.file,
        ])}
      />
      <P>
        We make Post0, so check the facts yourself; every source is linked at
        the end. This is not a full list. New apps for ChatGPT and Claude come
        out often.
      </P>

      <H2 id="how">How to post a video from the chat</H2>
      <UL
        items={[
          <>
            <strong>Make an account in the posting app</strong> and connect your
            TikTok, Instagram and YouTube there.
          </>,
          <>
            <strong>Connect the app to your assistant.</strong> With Post0, the
            steps are in the <A href="/mcp/chatgpt">ChatGPT guide</A> and the{' '}
            <A href="/mcp/claude">Claude guide</A>.
          </>,
          <>
            <strong>Give it the video and say where it goes.</strong> For
            example: “Post this to my TikTok, Instagram and YouTube tomorrow at
            6 pm, Bangkok time. Show me the captions first.”
          </>,
          <>
            <strong>Read it, then say yes.</strong> Check the captions, the
            YouTube title and who can see the TikTok.
          </>,
        ]}
      />

      <H2 id="choose">Which one should you pick?</H2>
      <UL
        items={[
          <>
            <strong>You post short videos to your own accounts:</strong> Post0.
            It takes the file in the chat, and Pro is a flat {monthly.price} a
            month for unlimited accounts.
          </>,
          <>
            <strong>You post text and images too:</strong> Buffer, with every
            post type on one calendar.
          </>,
          <>
            <strong>You want to ask about your numbers:</strong> Metricool, for
            analytics and competitors.
          </>,
          <>
            <strong>You build your own automations:</strong> Upload-Post, an API
            for 22 networks.
          </>,
          <>
            <strong>You use Android or Bluesky:</strong> Socialync.
          </>,
        ]}
      />

      <H2 id="limits">What none of them can do</H2>
      <P>
        An assistant cannot get around a platform’s own rules. Instagram only
        lets apps post to professional accounts, and each platform sets its own
        limits on length and file size. Check them in the{' '}
        <A href="/guides/tiktok-reels-shorts-video-specs">video specs guide</A>.
      </P>
    </Post0Article>
  );
}
