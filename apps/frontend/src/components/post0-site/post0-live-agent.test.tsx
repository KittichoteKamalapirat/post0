import { renderToReadableStream } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Post0LiveAgentPage from '../../app/(app)/agent/page';
import { POST0_LIVE_AGENT_SAMPLE } from './post0-live-agent-run';
import { Post0LiveAgent } from './post0-live-agent';

vi.mock('./site-account', () => ({ getSiteAccount: vi.fn(async () => null) }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

const render = async (node: React.ReactNode) => {
  const page = document.createElement('div');
  page.innerHTML = await new Response(
    await renderToReadableStream(node)
  ).text();
  return page;
};

describe('Live agent page', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is not found while the switch is off', () => {
    vi.stubEnv('POST0_AGENT_PAGE_ENABLED', 'false');
    expect(() => Post0LiveAgentPage()).toThrow('NEXT_NOT_FOUND');
  });

  it('shows the page and says the data is a sample when the switch is on', async () => {
    vi.stubEnv('POST0_AGENT_PAGE_ENABLED', 'true');
    const page = await render(Post0LiveAgentPage());
    expect(page.querySelector('h1')?.textContent).toContain(
      'An AI is running this TikTok account'
    );
    expect(page.querySelector('[role="note"]')?.textContent).toContain(
      'Sample page'
    );
  });

  it('lists posts with the most viewed first', async () => {
    const page = await render(<Post0LiveAgent run={POST0_LIVE_AGENT_SAMPLE} />);
    const posts = [...page.querySelectorAll('ol')[0].querySelectorAll('li')];
    expect(posts.map((post) => post.textContent)).toEqual([
      'Day 83 serve mistakes that cost you every game41,200 views',
      'Day 11I fixed my toss in 7 days. Here is the drill.18,900 views',
      'Day 4Stop bending your elbow here9,700 views',
      'Day 2Tips for a better serve640 views',
    ]);
  });

  it('hides the sample note for a real run', async () => {
    const page = await render(
      <Post0LiveAgent run={{ ...POST0_LIVE_AGENT_SAMPLE, sample: false }} />
    );
    expect(page.querySelector('[role="note"]')).toBeNull();
  });
});
