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

let left: number;
let refuse: { status: number; body: unknown } | null;

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

// A stand-in for the API with the same answers and the same daily count
beforeEach(() => {
  left = 10;
  refuse = null;
  api.toast.mockReset();
  api.request.mockReset();
  api.request.mockImplementation((path: string, init?: RequestInit) => {
    if (!init) {
      return reply({ hookTest: { left, limit: 10 } });
    }
    if (refuse) {
      return reply(refuse.body, refuse.status);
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
