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

const api = vi.hoisted(() => ({ request: vi.fn(), toast: vi.fn() }));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, any>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) =>
      String(values?.[name])
    ),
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

let channels: { id: string; name: string; picture: null; identifier: string }[];
let report: unknown;

let left: number;
let formatsLeft: number;
let refuse: { status: number; body: unknown } | null;

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

// A stand-in for the API with the same answers and the same daily count
beforeEach(() => {
  left = 10;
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
  formatsLeft = 5;
  refuse = null;
  api.toast.mockReset();
  api.request.mockReset();
  api.request.mockImplementation((path: string, init?: RequestInit) => {
    if (!init) {
      return reply({
        hookTest: { left, limit: 10 },
        format: { left: formatsLeft, limit: 5 },
        grade: { channels, platforms: ['TikTok', 'Instagram'] },
      });
    }
    if (refuse) {
      return reply(refuse.body, refuse.status);
    }
    if (path === '/creator-tools/grade') {
      return reply(report);
    }
    if (path === '/creator-tools/format') {
      formatsLeft -= 1;
      return reply({ ...breakdown, left: formatsLeft, limit: 5 });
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
