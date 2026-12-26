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
  line: 'Here are some tips',
  score: 38,
  reason: 'No number and no result.',
  stronger: [
    { line: 'I cook dinner in [9 minutes]', score: 91 },
    { line: 'Stop chopping first', score: 79 },
    { line: 'Three things slow cooks do', score: 64 },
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
  fixes: ['Cut the small print', 'Add a [4.8 stars] line'],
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
let formatsLeft: number;
let refuse: { status: number; body: unknown } | null;

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

// A stand-in for the API with the same answers and the same daily count
beforeEach(() => {
  left = 10;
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
  api.request.mockReset();
  api.request.mockImplementation((path: string, init?: RequestInit) => {
    if (!init) {
      return reply({
        hookTest: { left, limit: 10 },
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
    left -= 1;
    return reply({
      ...result,
      line: JSON.parse(String(init.body)).line.trim(),
      left,
      limit: 10,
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
  fireEvent.click(screen.getByRole('button', { name: 'Test my line' }));
};

it('scores a line, shows three stronger versions and one test fewer', async () => {
  const field = await open();
  expect(screen.getByText('10 of 10 free tests left today')).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Test my line' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  test(field, ' Here are some tips ');

  expect(await screen.findByText('38')).toBeTruthy();
  expect(screen.getByText('Here are some tips')).toBeTruthy();
  expect(screen.getByText('No number and no result.')).toBeTruthy();
  expect(
    screen
      .getAllByRole('listitem')
      .slice(0, 3)
      .map((item) => item.textContent)
  ).toEqual([
    '91I cook dinner in [9 minutes]Copy',
    '79Stop chopping firstCopy',
    '64Three things slow cooks doCopy',
  ]);
  expect(screen.getByText('9 of 10 free tests left today')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Test another line' }));
  expect(screen.getByText('9 of 10 free tests left today')).toBeTruthy();
});

it('copies a stronger version', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  test(await open(), 'Here are some tips');

  fireEvent.click((await screen.findAllByRole('button', { name: 'Copy' }))[1]);

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Copied', 'success')
  );
  expect(writeText).toHaveBeenCalledWith('Stop chopping first');
});

it('says why when the server refuses, and keeps the line', async () => {
  refuse = { status: 429, body: { message: 'Come back tomorrow.' } };
  const field = await open();

  test(field, 'Here are some tips');

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Come back tomorrow.', 'warning')
  );
  expect(field.value).toBe('Here are some tips');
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

it('stops testing when today is used up', async () => {
  left = 0;
  const field = await open();
  fireEvent.change(field, { target: { value: 'A line' } });

  expect(
    screen.getByText(
      'You used all your free tests for today. Come back tomorrow.'
    )
  ).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Test my line' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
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
  fireEvent.click(screen.getByRole('button', { name: 'Hook test' }));
  expect(screen.getByText('10 of 10 free tests left today')).toBeTruthy();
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

it('scores an ad, names its format and says what to fix first', async () => {
  const { file, run } = await openAd();
  expect(screen.getByText('5 of 5 free ad scores left today')).toBeTruthy();
  expect(run.disabled).toBe(true);

  const picture = ad();
  fireEvent.change(file, { target: { files: [picture] } });
  fireEvent.click(run);

  expect(await screen.findByText('61')).toBeTruthy();
  expect(api.request.mock.calls.at(-1)![1].body.get('file').name).toBe('ad');
  expect(screen.getByRole('heading', { name: 'Us vs them' })).toBeTruthy();
  expect(
    screen
      .getAllByRole('listitem')
      .slice(0, 4)
      .map((item) => item.textContent)
  ).toEqual([
    '1Cut the small print',
    '2Add a [4.8 stars] line',
    '15/20Stops the scrollThe red cross catches the eye.',
    '6/20Clear at a glanceThe small print is unreadable.',
  ]);
  expect(screen.getByText('4 of 5 free ad scores left today')).toBeTruthy();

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
  expect(screen.getByRole('heading', { name: 'Andy IG' })).toBeTruthy();
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual([
    'APeople like it: Grade ALikes for every 100 views: 5.2',
    'DPeople send it on: Grade DShares for every 100 views: 0.1' +
      'Try this: make a video for one kind of person, so viewers send it to that person.',
  ]);
  expect(screen.getAllByText(/No AI is used/).length).toBeGreaterThan(0);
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

  expect(await screen.findByText('Rising around tennis serve')).toBeTruthy();
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual([
    'kick & serveBreakoutSee on YouTubeWrite a script',
    'serve toss+1,250%See on YouTubeWrite a script',
    'slow motion serveSee on YouTubeWrite a script',
  ]);
  expect(JSON.parse(String(api.request.mock.calls.at(-1)![1].body))).toEqual({
    niche: 'tennis serve',
    period: '365',
  });
  expect(screen.getByText(/^Last 12 months\. Growth/)).toBeTruthy();
  expect(screen.getByText(/Few searches are growing here/)).toBeTruthy();
  expect(screen.getByText('4 of 5 free searches left today')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'Write a script: kick & serve' })
      .getAttribute('href')
  ).toBe('/create?format=tips&idea=kick%20%26%20serve&write=1');
});

it('shows topics without a script link while Create is off', async () => {
  api.createEnabled = false;
  await findTopics();

  await screen.findByText('Rising around tennis serve');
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
  expect(
    screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent)
  ).toEqual(['Repeat', 'New hook', 'Stop', 'No clear sign']);
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual([
    expect.stringMatching(
      /^Three serve mistakes.*24,000 views6.1 shares per 1,000 views$/
    ),
    expect.stringMatching(/^Why your toss drifts.*600 views50 shares/),
    expect.stringMatching(/^A post without words.*300 views$/),
    expect.stringMatching(/^My warm-up.*1,000 views2 shares/),
  ]);
  expect(
    screen
      .getByRole('link', { name: 'Three serve mistakes' })
      .getAttribute('href')
  ).toBe('https://tiktok.test/24000');
  expect(screen.getByText(/platform gave no numbers: 1\./)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Test a new hook' }));
  expect(
    screen
      .getByRole('button', { name: 'Hook test' })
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
  expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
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
