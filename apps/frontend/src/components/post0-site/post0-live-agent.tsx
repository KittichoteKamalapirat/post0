import Link from 'next/link';
import {
  post0PrimaryButton,
  post0SecondaryButton,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_LIVE_AGENT_SETUP,
  post0BestFirst,
  type Post0LiveAgentRun,
} from '@post0/frontend/components/post0-site/post0-live-agent-run';

const count = (value: number) => value.toLocaleString('en-US');

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const Post0LiveAgent = ({ run }: { run: Post0LiveAgentRun }) => {
  const started = run.day > 0;
  const stats = [
    ...(run.followers === undefined
      ? []
      : [{ value: count(run.followers), label: 'followers' }]),
    { value: count(run.views), label: 'views since day 1' },
    { value: count(run.postCount), label: 'posts' },
    ...(run.aiSpend
      ? [{ value: run.aiSpend, label: 'spent on AI so far' }]
      : []),
  ];
  return (
    <>
      <section className="px-6 pb-12 pt-10 md:px-12">
        <div className="mx-auto max-w-6xl">
          {run.sample && (
            <p
              role="note"
              className="mb-6 rounded-[8px] border border-[#e5dfd5] bg-white px-4 py-3 text-sm font-semibold text-[#625f58]"
            >
              Sample page. The account, numbers and notes below are examples,
              not real results.
            </p>
          )}
          <p className="text-sm font-semibold text-[#625f58]">
            {run.account} on {run.platform} ·{' '}
            {started
              ? `Day ${run.day} of ${run.totalDays}`
              : `Starts ${longDate(run.startDate)}`}
          </p>
          <h1 className="mt-3 max-w-4xl text-4xl font-bold leading-tight md:text-6xl">
            {started
              ? `An AI is running this ${run.platform} account. Watch it live.`
              : `An AI will run this ${run.platform} account for ${run.totalDays} days.`}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-[#625f58]">
            Every week it reads the results and makes seven new posts. A person
            approves each one, and Post0 does the posting.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#setup" className={post0PrimaryButton}>
              Copy this setup
            </Link>
            <Link href="/mcp" className={post0SecondaryButton}>
              How Post0 works with AI
            </Link>
          </div>
          <dl className="mt-12 grid grid-cols-2 gap-4 md:flex">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col-reverse rounded-[8px] border border-[#e5dfd5] bg-white p-5 md:flex-1"
              >
                <dt className="mt-2 text-sm text-[#625f58]">{stat.label}</dt>
                <dd className="text-3xl font-bold md:text-4xl">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="px-6 pb-12 md:px-12">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold">The AI&apos;s notes</h2>
            {!run.notes.length && (
              <p className="mt-5 text-[#625f58]">
                No notes yet. The AI writes one after it reads its results.
              </p>
            )}
            <ul className="mt-5 space-y-3">
              {run.notes.map((note) => (
                <li
                  key={note.text}
                  className="rounded-[8px] border border-[#e5dfd5] bg-white p-5"
                >
                  <p className="text-xs font-semibold uppercase text-[#78716c]">
                    Day {note.day}
                  </p>
                  <p className="mt-1 leading-7">{note.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Top posts, best first</h2>
            {!run.posts.length && (
              <p className="mt-5 text-[#625f58]">No posts yet.</p>
            )}
            <ol className="mt-5 space-y-3">
              {post0BestFirst(run.posts).map((post) => (
                <li
                  key={post.url || post.hook}
                  className="flex items-center gap-4 rounded-[8px] border border-[#e5dfd5] bg-white p-5"
                >
                  <span className="w-14 shrink-0 text-xs font-semibold uppercase text-[#78716c]">
                    Day {post.day}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold leading-6">
                    {post.url ? (
                      <a
                        href={post.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-4"
                      >
                        {post.hook || 'See the post'}
                      </a>
                    ) : (
                      post.hook
                    )}
                  </span>
                  {post.views !== undefined && (
                    <span className="shrink-0 font-bold">
                      {count(post.views)} views
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="setup" className="px-6 pb-20 md:px-12">
        <div className="mx-auto max-w-6xl rounded-[8px] bg-[#151515] p-8 text-white md:p-10">
          <h2 className="text-2xl font-bold">Run this on your own account</h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            {POST0_LIVE_AGENT_SETUP.map((step, index) => (
              <li key={step}>
                <p className="text-xs font-semibold uppercase text-[#d6d3d1]">
                  Step {index + 1}
                </p>
                <p className="mt-1 leading-7">{step}</p>
              </li>
            ))}
          </ol>
          <Link
            href="/auth/login"
            className="mt-8 inline-flex h-[46px] items-center rounded-full bg-white px-6 text-sm font-semibold text-[#151515] hover:opacity-90"
          >
            Start free
          </Link>
        </div>
      </section>
    </>
  );
};
