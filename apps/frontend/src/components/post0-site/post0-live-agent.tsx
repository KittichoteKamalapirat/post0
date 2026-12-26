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

export const Post0LiveAgent = ({ run }: { run: Post0LiveAgentRun }) => {
  const stats = [
    { value: count(run.followers), label: 'followers, from 0' },
    { value: count(run.views), label: 'views' },
    { value: count(run.postCount), label: 'posts' },
    { value: run.aiSpend, label: 'spent on AI so far' },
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
            {run.account} on {run.platform} · Day {run.day} of {run.totalDays}
          </p>
          <h1 className="mt-3 max-w-4xl text-4xl font-bold leading-tight md:text-6xl">
            An AI is running this {run.platform} account. Watch it live.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-[#625f58]">
            It started at zero followers. Every week it reads the results and
            makes seven new posts. A person approves each one, and Post0 does
            the posting.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#setup" className={post0PrimaryButton}>
              Copy this setup
            </Link>
            <Link href="/mcp" className={post0SecondaryButton}>
              How Post0 works with AI
            </Link>
          </div>
          <dl className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-4">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col-reverse rounded-[8px] border border-[#e5dfd5] bg-white p-5"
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
            <ol className="mt-5 space-y-3">
              {post0BestFirst(run.posts).map((post) => (
                <li
                  key={post.hook}
                  className="flex items-center gap-4 rounded-[8px] border border-[#e5dfd5] bg-white p-5"
                >
                  <span className="w-14 shrink-0 text-xs font-semibold uppercase text-[#78716c]">
                    Day {post.day}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold leading-6">
                    {post.hook}
                  </span>
                  <span className="shrink-0 font-bold">
                    {count(post.views)} views
                  </span>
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
