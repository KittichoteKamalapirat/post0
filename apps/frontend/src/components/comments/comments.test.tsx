import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Comments } from './comments';
import type { CommentsPage, Conversation } from './comments.types';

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

const conversation = (
  id: string,
  extra: Partial<Conversation> = {}
): Conversation => ({
  id,
  text: `Words of ${id}`,
  author: id,
  own: false,
  createdAt: '2027-01-01T01:00:00+0000',
  lastAt: '2027-01-01T01:00:00+0000',
  channel: 'insta',
  post: {
    id: 'p',
    text: 'My serve',
    url: 'https://www.instagram.com/p/1/',
  },
  replies: [],
  waiting: true,
  ...extra,
});
const page = (extra: Partial<CommentsPage> = {}): CommentsPage => ({
  channels: [
    {
      id: 'insta',
      name: 'Andy',
      picture: null,
      identifier: 'instagram-standalone',
      replyMaxLength: 300,
      failed: false,
    },
  ],
  platforms: ['Instagram'],
  comments: [conversation('mia'), conversation('leo')],
  ...extra,
});
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

const open = (data: CommentsPage, reply = answer(201, {})) => {
  api.request.mockImplementation(async (path: string) =>
    path === '/comments' ? answer(200, data) : reply
  );
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <Comments />
    </SWRConfig>
  );
};

beforeEach(() => {
  api.request.mockReset();
  api.toast.mockReset();
});
afterEach(cleanup);

it('asks for a channel when there is none', async () => {
  open(page({ channels: [], comments: [] }));
  await screen.findByText(
    'Connect Instagram to read and answer comments here.'
  );
});

it('sends a reply and moves the comment to Answered', async () => {
  open(
    page(),
    answer(201, {
      id: 'new',
      text: 'Thank you!',
      author: '',
      own: true,
      createdAt: '2027-01-01T02:00:00+0000',
    })
  );
  await screen.findByText('Waiting for your reply: 2');
  fireEvent.click(screen.getByRole('button', { name: 'Reply to mia' }));
  const send = screen.getByRole('button', { name: 'Send reply' });
  expect(send).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByLabelText('Reply to mia'), {
    target: { value: ' Thank you! ' },
  });
  fireEvent.click(send);

  await screen.findByText('Waiting for your reply: 1');
  const [path, options] = api.request.mock.calls.at(-1)!;
  expect(path).toBe('/comments/reply');
  expect(JSON.parse(options.body)).toEqual({
    integration: 'insta',
    comment: 'mia',
    message: 'Thank you!',
  });
  const answered = screen.getByText('Answered').closest('details')!;
  within(answered).getByText('Words of mia');
  within(answered).getByText('Thank you!');
  expect(api.toast).toHaveBeenCalledWith('Reply sent', 'success');
});

it('keeps the words and says why when a reply is refused', async () => {
  open(page(), answer(400, { message: 'This comment was deleted' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reply to mia' }));
  const field = screen.getByLabelText('Reply to mia');
  fireEvent.change(field, { target: { value: 'Hi' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  await screen.findByText('This comment was deleted');
  expect(field).toHaveProperty('value', 'Hi');
  screen.getByText('Waiting for your reply: 2');
});

it('names a channel that could not be read, and claims nothing about it', async () => {
  const { channels } = page();
  open(page({ channels: [{ ...channels[0], failed: true }], comments: [] }));
  await screen.findByText(/Could not read the comments of Andy/);
  expect(screen.queryByText('No comments are waiting for you')).toBeNull();
});

it('offers to try again when nothing loads', async () => {
  api.request.mockResolvedValueOnce(answer(500, {}));
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <Comments />
    </SWRConfig>
  );
  const again = await screen.findByRole('button', { name: 'Try again' });
  api.request.mockResolvedValue(answer(200, page()));
  fireEvent.click(again);
  await waitFor(() => screen.getByText('Waiting for your reply: 2'));
});

it('warns before a second send when it is not known if the reply arrived', async () => {
  open(page(), answer(502, { message: 'Bad Gateway' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reply to mia' }));
  fireEvent.change(screen.getByLabelText('Reply to mia'), {
    target: { value: 'Hi' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  await screen.findByText(/before you send it again/);
});
