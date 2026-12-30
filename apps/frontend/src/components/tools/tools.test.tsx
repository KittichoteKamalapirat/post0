import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Tools } from './tools';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  toast: vi.fn(),
  createEnabled: true,
  compose: vi.fn(),
}));

vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({
    useOpenComposer: () => api.compose,
  })
);
vi.mock('@post0/frontend/components/seo/seo.weekly', () => ({
  UpgradeButton: () => <button type="button">Upgrade to Post0 Pro</button>,
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, any>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) =>
      String(values?.[name])
    ),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ createEnabled: api.createEnabled }),
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: api.toast }),
}));

const result = {
  id: 'own',
  line: 'Here are some tips',
  score: 38,
  reason: 'No number and no result.',
  stronger: [
    { id: 'a', line: 'I cook dinner in [9 minutes]', score: 91, works: false },
    { id: 'b', line: 'Stop chopping first', score: 79, works: false },
    { id: 'c', line: 'Three things slow cooks do', score: 64, works: false },
  ],
};

const breakdown = {
  name: 'Mistake, then fix',
  why: 'It opens on a mistake the viewer makes.',
  beats: [
    { part: 'Hook', does: 'Names a mistake', line: 'You plan meals wrong' },
    { part: 'Fix', does: 'Shows the fix', line: 'Plan [3] dinners, not 7' },
  ],
};

const adScore = {
  score: 61,
  format: 'usVsThem',
  parts: [
    { key: 'stop', points: 15, note: 'The red cross catches the eye.' },
    { key: 'clear', points: 6, note: 'The small print is unreadable.' },
  ],
  verdict: 'The colors work, but nobody can read it.',
  fixes: [
    { part: 'clear', title: 'Cut the small print', text: 'Keep one line.' },
    { part: 'stop', title: 'Add a face', text: 'Put it on [the left].' },
    { part: 'clear', title: 'Make it bigger', text: 'Use one font.' },
  ],
};

let channels: { id: string; name: string; picture: null; identifier: string }[];
let report: unknown;
let next: Record<string, unknown>;

const nextPost = (
  hook: string,
  views: number,
  shares: number | null,
  mark: string | null = null
) => ({
  id: String(views),
  hook,
  publishDate: '2026-12-01T12:00:00.000Z',
  url: `https://tiktok.test/${views}`,
  views,
  shares,
  mark,
});

const topics = {
  niche: 'tennis serve',
  period: '365',
  rising: [
    { query: 'kick & serve', growth: 41250, breakout: true },
    { query: 'serve toss', growth: 1250, breakout: false },
  ],
  popular: ['slow motion serve'],
};

let rising: { left: number; limit: number } | null;
let left: number;
let pro: boolean;
let results: Record<string, unknown>;
let formatsLeft: number;
let refuse: { status: number; body: unknown } | null;

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

// A stand-in for the API with the same answers and the same daily count
beforeEach(() => {
  left = 5;
  pro = false;
  results = { usual: null, posts: [], waiting: [], lessons: null };
  rising = { left: 5, limit: 5 };
  api.createEnabled = true;
  channels = [
    { id: 'tiktok', name: 'Andy', picture: null, identifier: 'tiktok' },
    { id: 'insta', name: 'Andy IG', picture: null, identifier: 'instagram' },
  ];
  report = {
    views: 10000,
    grade: 'C',
    subjects: [
      { key: 'likes', per100: 5.2, grade: 'A' },
      { key: 'shares', per100: 0.1, grade: 'D' },
    ],
  };
  next = {
    usual: { views: 1000, shares: 2.5 },
    missing: 0,
    unread: 1,
    posts: [
      nextPost('Three serve mistakes', 24000, 6.1, 'repeat'),
      nextPost('My warm-up', 1000, 2),
      nextPost('Why your toss drifts', 600, 50, 'newHook'),
      nextPost('', 300, null, 'stop'),
    ],
  };
  formatsLeft = 5;
  refuse = null;
  api.toast.mockReset();
  api.compose.mockReset();
  api.request.mockReset();
  api.request.mockImplementation((path: string, init?: RequestInit) => {
    if (path.startsWith('/creator-tools/hook-results')) {
      return refuse ? reply(refuse.body, refuse.status) : reply(results);
    }
    if (!init) {
      return reply({
        hookTest: { left, limit: 5, pro },
        format: { left: formatsLeft, limit: 5 },
        rising,
        ad: { left: 5, limit: 5 },
        grade: { channels, platforms: ['TikTok', 'Instagram'] },
      });
    }
    if (refuse) {
      return reply(refuse.body, refuse.status);
    }
    if (path === '/creator-tools/next') {
      return reply(next);
    }
    if (path === '/creator-tools/grade') {
      return reply(report);
    }
    if (path === '/creator-tools/rising') {
      return reply({ ...topics, left: 4, limit: 5 });
    }
    if (path === '/creator-tools/format') {
      formatsLeft -= 1;
      return reply({ ...breakdown, left: formatsLeft, limit: 5 });
    }
    if (path === '/creator-tools/ad-score') {
      return reply({ ...adScore, left: 4, limit: 5 });
    }
    if (path.startsWith('/creator-tools/hook-test/')) {
      return reply({ linked: true });
    }
    left -= 1;
    return reply({
      ...result,
      line: JSON.parse(String(init.body)).line.trim(),
      left,
      limit: 5,
      pro,
    });
  });
});
afterEach(cleanup);

const open = async () => {
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <Tools />
    </SWRConfig>
  );
  return (await screen.findByLabelText(
    'The first line of your video'
  )) as HTMLTextAreaElement;
};

const test = (field: HTMLTextAreaElement, line: string) => {
  fireEvent.change(field, { target: { value: line } });
  fireEvent.click(screen.getByRole('button', { name: 'Score it' }));
};

it('scores a line next to the best new one, and lists the others', async () => {
  const field = await open();
  expect(screen.getByText('5 of 5 free scores left this month')).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Score it' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  test(field, ' Here are some tips ');

  await screen.findByText('Best new line');
  expect(screen.getAllByText('Your line')[0].parentElement!.textContent).toBe(
    '38Your line'
  );
  expect(screen.getByText('Best new line').parentElement!.textContent).toBe(
    '91Best new line'
  );
  expect(screen.getAllByText('Here are some tips')).toHaveLength(2);
  expect(
    screen.getByRole('heading', { name: 'No number and no result.' })
  ).toBeTruthy();
  expect(screen.getByText('I cook dinner in [9 minutes]')).toBeTruthy();
  expect(
    screen
      .getAllByRole('radio')
      .map((radio) => [
        radio.closest('label')!.textContent,
        (radio as HTMLInputElement).checked,
      ])
  ).toEqual([
    ['I cook dinner in [9 minutes]91', true],
    ['Stop chopping first79', false],
    ['Three things slow cooks do64', false],
    ['Here are some tipsYour line38', false],
  ]);
  expect(screen.getByText('4 of 5 free scores left this month')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Score another line' }));
  expect(screen.getByText('4 of 5 free scores left this month')).toBeTruthy();
});

it('says the line is the best one when no new line beats it', async () => {
  result.score = 95;
  test(await open(), 'Here are some tips');

  await screen.findByRole('radio', { name: /Here are some tips/ });
  result.score = 38;
  expect(screen.queryByText('Best new line')).toBeNull();
  expect(
    (
      screen.getByRole('radio', {
        name: /Here are some tips/,
      }) as HTMLInputElement
    ).checked
  ).toBe(true);
});

it('copies the picked line', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  test(await open(), 'Here are some tips');

  fireEvent.click(
    await screen.findByRole('button', { name: 'Copy this line' })
  );
  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Copied', 'success')
  );
  expect(writeText).toHaveBeenLastCalledWith('I cook dinner in [9 minutes]');

  fireEvent.click(screen.getByRole('radio', { name: /Stop chopping first/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy this line' }));
  expect(writeText).toHaveBeenLastCalledWith('Stop chopping first');
});

it('picks the kind of line that works, and keeps its score with the post', async () => {
  result.stronger[1].works = true;
  api.compose.mockImplementation(async (_values, onSaved) =>
    onSaved(
      [
        { postId: 'p1', integration: 'youtube' },
        { postId: 'p2', integration: 'insta' },
      ],
      'schedule'
    )
  );
  results.waiting = [
    {
      id: 'p2',
      line: 'Stop chopping first',
      score: 79,
      readyAt: '2027-01-06T12:00:00.000Z',
    },
  ];
  test(await open(), 'Here are some tips');

  await screen.findByText('This kind works for you');
  result.stronger[1].works = false;
  fireEvent.click(screen.getByRole('button', { name: 'Post with this line' }));

  expect(await screen.findByText('Now we wait 7 days')).toBeTruthy();
  expect(api.compose.mock.calls[0][0]).toEqual([
    { content: 'Stop chopping first' },
  ]);
  expect(api.request).toHaveBeenCalledWith('/creator-tools/hook-test/b/posts', {
    method: 'POST',
    body: JSON.stringify({ posts: ['p1', 'p2'] }),
  });
  expect(api.request).toHaveBeenCalledWith(
    '/creator-tools/hook-results?integration=insta'
  );
  expect(screen.getByText('Still waiting')).toBeTruthy();
});

it('keeps the score with a draft, and stays on the line', async () => {
  api.compose.mockImplementation(async (_values, onSaved) =>
    onSaved([{ postId: 'p1', integration: 'insta' }], 'draft')
  );
  test(await open(), 'Here are some tips');
  fireEvent.click(
    await screen.findByRole('button', { name: 'Post with this line' })
  );

  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      '/creator-tools/hook-test/a/posts',
      expect.anything()
    )
  );
  expect(screen.getByRole('button', { name: 'Share my score' })).toBeTruthy();
  expect(screen.queryByText('Nothing to check yet')).toBeNull();
});

const scored = (
  line: string,
  score: number,
  views: number,
  times: number | null
) => ({
  id: line,
  line,
  score,
  views,
  times,
  publishDate: '2026-12-01T12:00:00.000Z',
  url: 'https://tiktok.test/1',
});

const openStep = async (name: string) => {
  await open();
  fireEvent.click(screen.getByRole('button', { name }));
};

it.each([
  [78, 2.3, 'The score was right. This one worked.'],
  [30, 0.4, 'The score was right. Few people stopped.'],
  [30, 2, 'We scored it too low. People liked it.'],
  [78, 0.5, 'We scored it too high. Few people stopped.'],
  [78, 1.1, 'This one did about as well as usual.'],
  [78, null, 'Too early to tell'],
])(
  'says how a score of %s with %sx the views did',
  async (score, times, words) => {
    results.posts = [scored('A line', score, 2300, times)];
    await openStep('After 7 days');

    expect(await screen.findByRole('heading', { name: words })).toBeTruthy();
  }
);

it('says there is nothing to check before the first scored post', async () => {
  await openStep('After 7 days');

  expect(await screen.findByText('Nothing to check yet')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Score a video' }));
  expect(screen.getByRole('button', { name: 'Score it' })).toBeTruthy();
});

it('keeps the lessons for Pro', async () => {
  results.posts = Array.from({ length: 11 }, (_post, index) =>
    scored(`Line ${index}`, 70, 1000, 1)
  );
  await openStep('What you learned');

  expect(
    await screen.findByText('Your 11 posts are enough to learn from')
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeTruthy();
});

it('shows which kind of line works', async () => {
  results.posts = [scored('A line', 70, 1000, 1)];
  results.lessons = {
    missing: 0,
    kinds: [
      { kind: 'question', posts: 4, views: 3000, times: 3 },
      { kind: 'news', posts: 2, views: 500, times: 0.5 },
    ],
    best: 'question',
    worst: null,
    scores: {
      high: { posts: 5, views: 2800, times: 2.8 },
      low: { posts: 5, views: 600, times: 0.6 },
    },
  };
  await openStep('What you learned');

  expect(
    await screen.findByText('Questions get you the most views')
  ).toBeTruthy();
  expect(screen.getByText('3x')).toBeTruthy();
  expect(screen.getByText('3,000 views (4 posts)')).toBeTruthy();
  expect(screen.getByText('500 views, too few posts (2)')).toBeTruthy();
  expect(screen.getByText('High scores did get more views')).toBeTruthy();
});

it('says how many scored posts the lessons still need', async () => {
  results.posts = [scored('A line', 70, 1000, 1)];
  results.lessons = {
    missing: 9,
    kinds: [],
    best: null,
    worst: null,
    scores: null,
  };
  await openStep('What you learned');

  expect(await screen.findByText(/You have 1\./)).toBeTruthy();
});

it('says when the channel could not be read', async () => {
  await open();
  refuse = { status: 424, body: {} };
  fireEvent.click(screen.getByRole('button', { name: 'After 7 days' }));

  expect(await screen.findByRole('alert')).toBeTruthy();
});

it('says why when the server refuses, and keeps the line', async () => {
  refuse = { status: 429, body: { message: 'Come back tomorrow.' } };
  const field = await open();

  test(field, 'Here are some tips');

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Come back tomorrow.', 'warning')
  );
  expect(
    (
      screen.getByLabelText(
        'The first line of your video'
      ) as HTMLTextAreaElement
    ).value
  ).toBe('Here are some tips');
});

it('hides a crash behind plain words', async () => {
  refuse = { status: 500, body: { message: 'ECONNRESET' } };
  test(await open(), 'Here are some tips');

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'Could not test this line. Try again.',
      'warning'
    )
  );
});

it('stops scoring when the month is used up, and Pro when the day is', async () => {
  left = 0;
  const field = await open();
  fireEvent.change(field, { target: { value: 'A line' } });

  expect(
    screen.getByText(
      'You used all your free scores for this month. Pro gives you 10 a day.'
    )
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Score it' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  cleanup();
  pro = true;
  await open();
  expect(
    screen.getByText('You used all your scores for today. Come back tomorrow.')
  ).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'Upgrade to Post0 Pro' })
  ).toBeNull();
});

const openFormat = async () => {
  await open();
  fireEvent.click(screen.getByRole('button', { name: 'Steal this format' }));
  return {
    words: screen.getByLabelText('What the video says') as HTMLTextAreaElement,
    idea: screen.getByLabelText(
      'What your video is about'
    ) as HTMLTextAreaElement,
    run: screen.getByRole('button', {
      name: 'Get the format',
    }) as HTMLButtonElement,
  };
};

it('breaks a video down and writes the same format for the idea', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  const { words, idea, run } = await openFormat();
  expect(screen.getByText('5 of 5 free breakdowns left today')).toBeTruthy();

  fireEvent.change(words, { target: { value: 'Too short' } });
  fireEvent.change(idea, { target: { value: 'A meal planner app' } });
  expect(run.disabled).toBe(true);

  fireEvent.change(words, {
    target: { value: 'I wasted two hours a week until I did this.' },
  });
  fireEvent.click(run);

  expect(await screen.findByText('Mistake, then fix')).toBeTruthy();
  expect(
    screen
      .getAllByRole('listitem')
      .slice(0, 2)
      .map((item) => item.textContent)
  ).toEqual([
    'Hook · Names a mistakeYou plan meals wrong',
    'Fix · Shows the fixPlan [3] dinners, not 7',
  ]);
  expect(screen.getByText('4 of 5 free breakdowns left today')).toBeTruthy();
  expect(JSON.parse(String(api.request.mock.calls.at(-1)![1].body))).toEqual({
    words: 'I wasted two hours a week until I did this.',
    idea: 'A meal planner app',
  });

  fireEvent.click(screen.getByRole('button', { name: 'Copy my script' }));
  await waitFor(() =>
    expect(writeText).toHaveBeenCalledWith(
      'You plan meals wrong\nPlan [3] dinners, not 7'
    )
  );

  // the hook test keeps its own count
  fireEvent.click(screen.getByRole('button', { name: 'Score my video' }));
  expect(screen.getByText('5 of 5 free scores left this month')).toBeTruthy();
});

it('keeps both texts when a breakdown is refused', async () => {
  refuse = { status: 429, body: { message: 'Come back tomorrow.' } };
  const { words, idea, run } = await openFormat();
  fireEvent.change(words, {
    target: { value: 'I wasted two hours a week until I did this.' },
  });
  fireEvent.change(idea, { target: { value: 'A meal planner app' } });
  fireEvent.click(run);

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Come back tomorrow.', 'warning')
  );
  expect(words.value).toBe('I wasted two hours a week until I did this.');
  expect(idea.value).toBe('A meal planner app');
});

const openAd = async () => {
  URL.createObjectURL = () => 'blob:ad';
  URL.revokeObjectURL = () => undefined;
  await open();
  fireEvent.click(screen.getAllByRole('button', { name: 'Score my ad' })[0]);
  return {
    file: screen.getByLabelText('Ad picture file'),
    run: screen.getAllByRole('button', {
      name: 'Score my ad',
    })[1] as HTMLButtonElement,
  };
};
const ad = (type = 'image/png') => new File(['ad'], 'ad', { type });

it('scores an ad, says how far each fix takes it, and copies the fixes', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  const { file, run } = await openAd();
  expect(screen.getByText('5 of 5 free ad scores left today')).toBeTruthy();
  expect(run.disabled).toBe(true);

  const picture = ad();
  fireEvent.change(file, { target: { files: [picture] } });
  fireEvent.click(run);

  expect((await screen.findByText('Now')).parentElement!.textContent).toBe(
    '61Now'
  );
  expect(api.request.mock.calls.at(-1)![1].body.get('file').name).toBe('ad');
  expect(
    screen.getByRole('heading', {
      name: 'The colors work, but nobody can read it.',
    })
  ).toBeTruthy();
  // 14 more for clear and 5 for stop, and clear counts once
  expect(
    screen.getByText('Up to, after 3 fixes').parentElement!.textContent
  ).toBe('80Up to, after 3 fixes');
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual([
    'Cut the small printKeep one line.+14',
    'Add a facePut it on [the left].+5',
    'Make it biggerUse one font.',
    '15/20Stops the scrollThe red cross catches the eye.',
    '6/20Clear at a glanceThe small print is unreadable.',
  ]);
  expect(screen.getByText('The format of this ad: Us vs them.')).toBeTruthy();
  expect(screen.getByText('4 of 5 free ad scores left today')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Copy the fixes' }));
  expect(writeText).toHaveBeenCalledWith(
    'Cut the small print\nKeep one line.\n\nAdd a face\nPut it on [the left].\n\nMake it bigger\nUse one font.'
  );

  fireEvent.click(screen.getByRole('button', { name: 'Score another ad' }));
  expect(screen.queryByAltText('Your ad')).toBeNull();
});

it('does not take a file that is not a picture, or is too big', async () => {
  const { file, run } = await openAd();
  fireEvent.change(file, { target: { files: [ad('video/mp4')] } });
  expect(api.toast).toHaveBeenCalledWith(
    'Use a JPG, PNG or WebP picture.',
    'warning'
  );
  const big = ad();
  Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
  fireEvent.change(file, { target: { files: [big] } });
  expect(api.toast).toHaveBeenCalledWith(
    'This picture is too big. The most is 10 MB.',
    'warning'
  );
  expect(run.disabled).toBe(true);
});

it('keeps the ad when the score is refused', async () => {
  refuse = { status: 429, body: { message: 'Come back tomorrow.' } };
  const { file, run } = await openAd();
  fireEvent.change(file, { target: { files: [ad()] } });
  fireEvent.click(run);

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Come back tomorrow.', 'warning')
  );
  expect(screen.getByAltText('Your ad')).toBeTruthy();
});

const openGrade = async () => {
  await open();
  fireEvent.click(screen.getByRole('button', { name: 'Grade my account' }));
};

it('grades the picked channel and says what to try where it is weak', async () => {
  await openGrade();
  fireEvent.click(screen.getByRole('button', { name: 'Andy IG (instagram)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Grade my channel' }));

  expect(
    await screen.findByText('From 10,000 views of your recent posts')
  ).toBeTruthy();
  expect(JSON.parse(String(api.request.mock.calls.at(-1)![1].body))).toEqual({
    integration: 'insta',
  });
  expect(screen.getByText('Andy IG')).toBeTruthy();
  expect(
    screen.getByRole('heading', {
      name: 'People like your posts, but few send them on.',
    })
  ).toBeTruthy();
  expect(screen.getByText('Your grade').parentElement!.textContent).toBe(
    'CYour grade'
  );
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual([
    'APeople like it: Grade A',
    'DPeople send it on: Grade D' +
      'Try this: make a video for one kind of person, so viewers send it to that person.',
  ]);
  expect(screen.getByText('Shares for every 100 views: 0.1')).toBeTruthy();
  expect(screen.getAllByText(/No AI is used/).length).toBeGreaterThan(0);

  fireEvent.click(
    screen.getByRole('button', { name: 'See what to post next' })
  );
  expect(
    screen
      .getByRole('button', { name: 'What to post next' })
      .getAttribute('aria-pressed')
  ).toBe('true');
});

it('says so when a channel has too few views to grade', async () => {
  report = { views: 40, grade: null, subjects: [] };
  await openGrade();
  fireEvent.click(screen.getByRole('button', { name: 'Grade my channel' }));

  expect(
    await screen.findByText(
      'Not enough views to grade yet. Post0 needs 100 views on your recent posts, and it found 40.'
    )
  ).toBeTruthy();
});

it('asks for a channel when none can be graded', async () => {
  channels = [];
  await openGrade();

  expect(
    screen.getByText(
      'Connect a channel first. Grades work for these for now: TikTok, Instagram.'
    )
  ).toBeTruthy();
  expect(
    screen.getByRole('link', { name: 'Connect a channel' }).getAttribute('href')
  ).toBe('/channels');
  expect(screen.queryByRole('button', { name: 'Grade my channel' })).toBeNull();
});

const findTopics = async () => {
  await open();
  fireEvent.click(screen.getByRole('button', { name: 'Rising topics' }));
  fireEvent.change(screen.getByLabelText('What your videos are about'), {
    target: { value: 'tennis serve' },
  });
  fireEvent.change(screen.getByLabelText('Period'), {
    target: { value: '365' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Find topics' }));
};

it('finds rising topics and links each to a script and to YouTube', async () => {
  await findTopics();

  expect(
    await screen.findByRole('heading', {
      name: '“kick & serve” is growing fastest.',
    })
  ).toBeTruthy();
  expect(screen.getByText('Breakout')).toBeTruthy();
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual(['+1,250%serve tossWrite', 'slow motion serveWrite']);
  expect(JSON.parse(String(api.request.mock.calls.at(-1)![1].body))).toEqual({
    niche: 'tennis serve',
    period: '365',
  });
  expect(screen.getAllByText('Last 12 months')).toHaveLength(2);
  expect(screen.getByText(/Few searches are growing here/)).toBeTruthy();
  expect(screen.getByText('4 of 5 free searches left today')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'Write a script about it' })
      .getAttribute('href')
  ).toBe('/create?format=tips&idea=kick%20%26%20serve&write=1');
  expect(
    screen
      .getByRole('link', { name: 'Write a script: serve toss' })
      .getAttribute('href')
  ).toBe('/create?format=tips&idea=serve%20toss&write=1');
  expect(
    screen
      .getByRole('link', { name: 'See on YouTube: serve toss' })
      .getAttribute('href')
  ).toBe('https://www.youtube.com/results?search_query=serve%20toss');
});

it('shows topics without a script link while Create is off', async () => {
  api.createEnabled = false;
  await findTopics();

  await screen.findByText('“kick & serve” is growing fastest.');
  expect(screen.queryByRole('link', { name: /Write a script/ })).toBeNull();
});

it('has no Rising topics when the server has no source for it', async () => {
  rising = null;
  await open();

  expect(screen.queryByRole('button', { name: 'Rising topics' })).toBeNull();
});

const openNext = async () => {
  await open();
  fireEvent.click(screen.getByRole('button', { name: 'What to post next' }));
  fireEvent.click(
    screen.getAllByRole('button', { name: 'Andy IG (instagram)' })[0]
  );
  fireEvent.click(screen.getByRole('button', { name: 'Show me what to post' }));
};

it('says what to post next and groups the posts by what to do', async () => {
  await openNext();

  expect(
    await screen.findByRole('heading', {
      name: 'Make another one like “Three serve mistakes”',
    })
  ).toBeTruthy();
  expect(JSON.parse(String(api.request.mock.calls.at(-1)![1].body))).toEqual({
    integration: 'insta',
  });
  expect(screen.getByText('your usual views').parentElement!.textContent).toBe(
    '24xyour usual views'
  );
  expect(
    screen.getByRole('link', { name: 'Make another one' }).getAttribute('href')
  ).toBe('/create?format=tips&idea=Three%20serve%20mistakes&write=1');
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual([
    expect.stringMatching(/^Three serve mistakes.*Repeat$/),
    expect.stringMatching(
      /^Why your toss drifts.*600 views · 50 shares per 1,000 viewsNew hook$/
    ),
    expect.stringMatching(/^A post without words.*300 viewsStop$/),
    expect.stringMatching(
      /^My warm-up.*1,000 views · 2 shares per 1,000 views$/
    ),
  ]);
  expect(
    screen
      .getByRole('link', { name: 'Why your toss drifts' })
      .getAttribute('href')
  ).toBe('https://tiktok.test/600');
  expect(screen.getByText(/platform gave no numbers: 1\./)).toBeTruthy();
});

it('sends a post that needs a new hook to the hook test', async () => {
  next = {
    ...next,
    posts: (next.posts as unknown[]).slice(1),
  };
  await openNext();

  expect(
    await screen.findByRole('heading', {
      name: 'Post “Why your toss drifts” again with a new hook',
    })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Test a new hook' }));
  expect(
    screen
      .getByRole('button', { name: 'Score my video' })
      .getAttribute('aria-pressed')
  ).toBe('true');
});

it('shows the posts without marks while there are too few', async () => {
  next = {
    ...next,
    missing: 8,
    unread: 0,
    posts: [nextPost('My warm-up', 1000, 2), nextPost('Second', 90, 0)],
  };
  await openNext();

  expect(
    await screen.findByRole('heading', { name: 'Too early to tell' })
  ).toBeTruthy();
  expect(screen.getByText(/It found 2\./)).toBeTruthy();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(
    screen.queryByRole('heading', { name: 'Your other posts' })
  ).toBeNull();
});

it('says why when the posts could not be read', async () => {
  refuse = { status: 424, body: { message: 'Could not read the posts.' } };
  await openNext();

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'Could not read the posts.',
      'warning'
    )
  );
});
