import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { internalFetch } from '@post0/helpers/utils/internal.fetch';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import {
  POST0_LIVE_AGENT_SAMPLE,
  type Post0LiveAgentRun,
} from '@post0/frontend/components/post0-site/post0-live-agent-run';
import { Post0LiveAgent } from '@post0/frontend/components/post0-site/post0-live-agent';

export const metadata: Metadata = {
  ...post0PageMetadata({
    title: 'An AI Runs This Account for 30 Days | Post0',
    description:
      'Follow one social account run by an AI through Post0: the posts, the views and what it changes each week.',
    path: '/agent',
  }),
  // stays out of search until the page is released
  robots: { index: false, follow: false },
};

// The run set up on the server, or the sample while there is none
const loadRun = async (): Promise<Post0LiveAgentRun> => {
  try {
    const response = await internalFetch('/public/agent-run', {
      cache: 'no-store',
    });
    const { run } = response.ok ? await response.json() : { run: null };
    return run ? { ...run, sample: false } : POST0_LIVE_AGENT_SAMPLE;
  } catch {
    // Marketing pages must still work when the app API is unavailable.
    return POST0_LIVE_AGENT_SAMPLE;
  }
};

export default async function Post0LiveAgentPage() {
  if (process.env.POST0_AGENT_PAGE_ENABLED !== 'true') {
    notFound();
  }
  const run = await loadRun();
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <Post0LiveAgent run={run} />
      <Post0SiteFooter />
    </main>
  );
}
