import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { POST0_LIVE_AGENT_SAMPLE } from '@post0/frontend/components/post0-site/post0-live-agent-run';
import { Post0LiveAgent } from '@post0/frontend/components/post0-site/post0-live-agent';

export const metadata: Metadata = {
  ...post0PageMetadata({
    title: 'An AI Runs This Account for 30 Days | Post0',
    description:
      'Follow one social account run by an AI through Post0: the posts, the views and what it changes each week.',
    path: '/agent',
  }),
  // sample data until a real account is chosen
  robots: { index: false, follow: false },
};

export default function Post0LiveAgentPage() {
  if (process.env.POST0_AGENT_PAGE_ENABLED !== 'true') {
    notFound();
  }
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <Post0LiveAgent run={POST0_LIVE_AGENT_SAMPLE} />
      <Post0SiteFooter />
    </main>
  );
}
