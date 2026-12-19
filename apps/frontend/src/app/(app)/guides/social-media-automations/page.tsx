import Link from 'next/link';
import { Post0ArticleSchema } from '@post0/frontend/components/post0-site/post0-article';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import {
  Post0SiteFooter,
  Post0SiteHeader,
  post0PrimaryButton,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';

const guide = POST0_GUIDES.find(
  ({ slug }) => slug === 'social-media-automations'
)!;
const path = `/guides/${guide.slug}`;
const videoId = 'Qz-LK9vLj6A';
const intro =
  'Post0 can turn a new blog article into a draft or reply to a post on X once it gets enough likes. Use either automation on its own or turn on both.';

export const metadata = post0PageMetadata({
  title: guide.title,
  path,
  description: guide.summary,
  article: { publishedTime: '2026-12-16', modifiedTime: guide.updatedOn },
});

export default function SocialMediaAutomationsGuide() {
  return (
    <main className="min-h-screen bg-post0-canvas text-post0-ink">
      <Post0ArticleSchema
        path={path}
        section={{ label: 'Guides', path: '/guides' }}
        title={guide.title}
        description={guide.summary}
        answerText={intro}
        image="/post0/automations.png"
        publishedOn="2026-12-16"
        updatedOn={guide.updatedOn}
      />
      <Post0SiteHeader />
      <article className="mx-auto max-w-[968px] px-5 pb-20 pt-8 md:px-6 md:pt-14">
        <header className="mx-auto max-w-[700px]">
          <nav
            aria-label="Breadcrumb"
            className="mb-8 text-[15px] text-post0-muted"
          >
            <Link href="/guides" className="underline underline-offset-4">
              Guides
            </Link>
            <span className="mx-3" aria-hidden="true">
              /
            </span>
            Social media automations
          </nav>
          <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-[-0.03em] md:text-[50px]">
            {guide.title}
          </h1>
          <p className="mt-5 text-[19px] leading-relaxed md:text-[21px]">
            {intro}
          </p>
          <p className="mt-5 text-sm text-post0-muted">
            Post0 team ·{' '}
            <time dateTime={guide.updatedOn}>December 16, 2026</time> · 2 min
            read
          </p>
        </header>
        <figure className="my-10">
          <video
            aria-label={guide.title}
            className="aspect-video w-full rounded-xl border border-post0-line bg-post0-fill"
            controls
            playsInline
            preload="none"
            poster="/post0/automations.png"
            src="/post0/automations.mp4"
          >
            <track
              kind="captions"
              src="/post0/automations.vtt"
              srcLang="en"
              label="English"
            />
          </video>
          <figcaption className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-post0-muted [&_a]:underline [&_a]:underline-offset-4">
            <a href={`https://youtu.be/${videoId}`}>Watch on YouTube (0:57)</a>
            <a href="#rss">RSS drafts</a>
            <a href="#replies">Replies on X</a>
          </figcaption>
        </figure>
        <div className="mx-auto max-w-[680px] text-lg leading-relaxed md:text-[19px] [&_h2]:mb-4 [&_h2]:mt-12 [&_h2]:scroll-mt-6 [&_h2]:text-[27px] [&_h2]:font-semibold [&_h2]:leading-tight [&_h2]:tracking-tight [&_li]:my-3 [&_li]:pl-1 [&_ol]:my-6 [&_ol]:list-decimal [&_ol]:pl-6">
          <h2 id="rss">Turn a new article into a draft</h2>
          <p>
            Say you publish a tennis tip every Friday. Your blog’s RSS feed
            lists your latest articles. Post0 checks that list about once an
            hour and adds the newest article’s link to a draft for each channel
            you choose. You’ll need a workspace plan that includes Autopost.
          </p>
          <ol>
            <li>
              Open{' '}
              <Link
                className="underline underline-offset-4"
                href="/settings?tab=autopost"
              >
                Settings → Autopost
              </Link>{' '}
              and select <strong>Add an autopost</strong>. In the video, this
              feature is called RSS to drafts.
            </li>
            <li>
              Give the feed a name and paste its RSS URL. Use the feed address
              from your blog. A link to a single article won’t work.
            </li>
            <li>
              Turn on <strong>Include the latest item</strong> to start with the
              article you just published. Leave it off to wait for the next one.
            </li>
            <li>
              Choose your channels. To reuse your own text, turn off{' '}
              <strong>Write drafts with AI</strong> and enter a caption. Post0
              adds the article link for you.
            </li>
            <li>
              Select <strong>Send test</strong> to check the feed, then{' '}
              <strong>Save</strong>. Open the calendar to review the draft and
              choose when to publish it.
            </li>
          </ol>
          <aside className="rounded-lg bg-post0-fill px-5 py-4 text-base leading-relaxed">
            <strong>Publishing several articles at once?</strong> Post0 checks
            the newest item in the feed. If you publish several between checks,
            you may need to add the others by hand.
          </aside>
          <h2 id="replies">Reply when a post on X reaches 10 likes</h2>
          <p>
            You can use this rule even if you don’t have a blog. It applies to
            future posts you publish through Post0 on the selected X account.
            The rule is available when X analytics is enabled.
          </p>
          <ol>
            <li>
              Open{' '}
              <Link
                className="underline underline-offset-4"
                href="/settings?tab=plugs"
              >
                Settings → Plugs
              </Link>{' '}
              and choose your connected X account. The video calls this
              auto-engagement.
            </li>
            <li>
              Choose <strong>Auto plug</strong> and select{' '}
              <strong>Set up plug</strong>. Enter the number of likes you want
              to trigger the reply.
            </li>
            <li>
              Write the reply. For a series of serve drills, you might ask
              “Where does your toss usually land?” Choose wording that fits
              every post on that account.
            </li>
            <li>
              Review the message and select <strong>Activate</strong>. Post0
              sends it publicly without asking you to approve it again.
            </li>
          </ol>
          <h2>When does the reply go live?</h2>
          <p>
            Post0 checks up to three times. The first check is about six hours
            after publication. With a target of 10 likes, a post with 8 likes at
            the first check gets no reply. If it has 12 at the next check, Post0
            replies then. If it stays below 10 at all three checks, the rule
            stops checking that post.
          </p>
          <p className="mt-5">
            To pause an automation, open its settings and turn off the switch
            beside the feed or rule. Turning off a reply rule affects future
            posts. Posts already published may still receive a reply.
          </p>
          <div className="mt-12 border-t border-post0-line pt-7">
            <Link href="/settings" className={post0PrimaryButton}>
              Open Post0 settings
            </Link>
          </div>
        </div>
      </article>
      <Post0SiteFooter />
    </main>
  );
}
