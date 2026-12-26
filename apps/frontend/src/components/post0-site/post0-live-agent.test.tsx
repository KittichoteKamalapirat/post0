import { renderToReadableStream } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Post0LiveAgentPage from '../../app/(app)/agent/page';
import { POST0_LIVE_AGENT_SAMPLE } from './post0-live-agent-run';
import { Post0LiveAgent } from './post0-live-agent';

vi.mock('./site-account', () => ({ getSiteAccount: vi.fn(async () => null) }));
const run = vi.hoisted(() => ({ answer: null as unknown, fails: false }));
vi.mock('@post0/helpers/utils/internal.fetch', () => ({
  internalFetch: vi.fn(async () => {
    if (run.fails) throw new Error('API is down');
    return { ok: true, json: async () => ({ run: run.answer }) };
  }),
}));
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
  afterEach(() => {
    vi.unstubAllEnvs();
    run.answer = null;
    run.fails = false;
  });

  it('is not found while the switch is off', async () => {
    vi.stubEnv('POST0_AGENT_PAGE_ENABLED', 'false');
    await expect(Post0LiveAgentPage()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('shows the page and says the data is a sample when the switch is on', async () => {
    vi.stubEnv('POST0_AGENT_PAGE_ENABLED', 'true');
    const page = await render(await Post0LiveAgentPage());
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

  it('still shows the sample when the app API is down', async () => {
    vi.stubEnv('POST0_AGENT_PAGE_ENABLED', 'true');
    run.fails = true;
    const page = await render(await Post0LiveAgentPage());
    expect(page.querySelector('[role="note"]')?.textContent).toContain(
      'Sample page'
    );
  });

  it('shows the real run once one is set up', async () => {
    vi.stubEnv('POST0_AGENT_PAGE_ENABLED', 'true');
    run.answer = {
      account: 'Coach Andy',
      platform: 'Instagram',
      startDate: '2027-01-07',
      day: 3,
      totalDays: 30,
      views: 5100,
      postCount: 2,
      notes: [],
      posts: [
        { day: 1, hook: 'Toss higher', views: 100, url: 'https://x.test/1' },
        { day: 2, hook: 'Bend later', views: 5000, url: 'https://x.test/2' },
      ],
    };
    const page = await render(await Post0LiveAgentPage());
    expect(page.querySelector('[role="note"]')).toBeNull();
    expect(page.textContent).toContain('Coach Andy on Instagram · Day 3 of 30');
    // no follower or cost number is made up when the run has none
    expect(
      [...page.querySelectorAll('dt')].map((label) => label.textContent)
    ).toEqual(['views since day 1', 'posts']);
    expect(page.textContent).toContain('No notes yet');
    expect(
      [...page.querySelectorAll('ol a')].map((link) =>
        link.getAttribute('href')
      )
    ).toEqual(['https://x.test/2', 'https://x.test/1']);
  });

  it('says when the run starts before its first day', async () => {
    const page = await render(
      <Post0LiveAgent
        run={{
          ...POST0_LIVE_AGENT_SAMPLE,
          sample: false,
          day: 0,
          views: 0,
          postCount: 0,
          notes: [],
          posts: [],
        }}
      />
    );
    expect(page.textContent).toContain('Starts January 7, 2027');
    expect(page.querySelector('h1')?.textContent).toBe(
      'An AI will run this TikTok account for 30 days.'
    );
    expect(page.textContent).toContain('No posts yet.');
  });
});
