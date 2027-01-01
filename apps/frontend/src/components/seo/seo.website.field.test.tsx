import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { FC, useState } from 'react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SeoWebsiteField } from './seo.website.field';

const api = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', async () => {
  const { createInstance } = await import('i18next');
  const en = await import(
    '@post0/react/translation/locales/en/translation.json'
  );
  const i18n = createInstance();
  await i18n.init({
    lng: 'en',
    resources: { en: { translation: en.default } },
  });
  const t = (...args: any[]) => (i18n.t as any)(...args);
  return { useT: () => t };
});

const ICON = 'data:image/png;base64,iVBORw0KGgo=';
// true when the name is wrong, and when the website or we were slow or down
const NOT_OPENED =
  'We could not open this website. Check the spelling, or try again in a minute.';

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });
const answers = (body: unknown, status = 200) =>
  api.request.mockImplementation(() => reply(body, status));

beforeEach(() => {
  vi.useFakeTimers();
  api.request.mockReset();
  answers({ reachable: true, icon: ICON });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const Field: FC<{ start: string }> = ({ start }) => {
  const [domain, setDomain] = useState(start);
  return <SeoWebsiteField value={domain} onChange={setDomain} />;
};
const show = (start = '') =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <Field start={start} />
    </SWRConfig>
  );

const input = () => screen.getByLabelText<HTMLInputElement>('Your website');
const type = (value: string) =>
  fireEvent.change(input(), { target: { value } });
const wait = (ms = 500) => act(() => vi.advanceTimersByTimeAsync(ms));
// the hosts asked about, each in the body of a POST, so no address holds one
const asked = () =>
  api.request.mock.calls.map(([path, options]) => {
    expect([options?.method, path]).toEqual(['POST', '/seo/website/icon']);
    return JSON.parse(options.body).domain;
  });
// what stands at the left of the field
const mark = () =>
  document.querySelector('img')?.getAttribute('src') ??
  (document.querySelector('.animate-spin')
    ? 'spinner'
    : document.querySelector('.lucide-globe')
    ? 'globe'
    : undefined);
const tick = () => document.querySelector('.lucide-check');
const clear = () => screen.queryByRole('button', { name: 'Clear website' });
const said = () => document.querySelector('[aria-live="polite"]')!.textContent;

it('shows a globe and asks nothing until what is typed is a website', async () => {
  show();
  expect(mark()).toBe('globe');
  expect(clear()).toBeNull();

  type('post0');
  await wait(5000);

  expect(mark()).toBe('globe');
  expect(clear()).not.toBeNull();
  expect(said()).toBe('');
  expect(asked()).toEqual([]);
});

it('looks the website up once typing pauses, with a spinner meanwhile', async () => {
  api.request.mockImplementation(() => new Promise(() => undefined));
  show();

  type('post0.co');
  await wait(400);
  type('post0.com');
  await wait(499);
  expect(asked()).toEqual([]);
  expect(mark()).toBe('globe');

  await wait(1);

  expect(asked()).toEqual(['post0.com']);
  expect(mark()).toBe('spinner');
  expect(tick()).toBeNull();
  expect(clear()).not.toBeNull();
});

it('asks about the host alone', async () => {
  show();
  type('https://www.Post0.ai/pricing?ref=1');
  await wait();

  expect(asked()).toEqual(['www.post0.ai']);
});

it('looks up a website that was filled in already', async () => {
  show('shop.example');
  await wait(0);

  expect(asked()).toEqual(['shop.example']);
});

it('shows the icon and a tick for a website that answers, and says so', async () => {
  show();
  type('post0.ai');
  await wait();

  expect(mark()).toBe(ICON);
  expect(document.querySelector('img')!.getAttribute('alt')).toBe('');
  expect(tick()).not.toBeNull();
  expect(clear()).toBeNull();
  expect(said()).toBe('Website found');
  expect(screen.queryByText(/Found:/)).toBeNull();
  expect(input().getAttribute('aria-describedby')).toBeNull();
});

it('keeps the globe, with the tick, for a website with no icon', async () => {
  answers({ reachable: true, icon: null });
  show();
  type('post0.ai');
  await wait();

  expect(mark()).toBe('globe');
  expect(tick()).not.toBeNull();
  expect(said()).toBe('Website found');
});

it('goes back to the globe when the browser cannot draw the icon', async () => {
  show();
  type('post0.ai');
  await wait();

  fireEvent.error(document.querySelector('img')!);

  expect(mark()).toBe('globe');
  expect(tick()).not.toBeNull();
});

it('says when a website cannot be opened, and links that to the field', async () => {
  answers({ reachable: false });
  show();
  type('post0.aii');
  await wait();

  expect(mark()).toBe('globe');
  expect(tick()).toBeNull();
  expect(clear()).not.toBeNull();
  expect(said()).toBe(NOT_OPENED);
  const described = input().getAttribute('aria-describedby')!;
  expect(document.getElementById(described)!.textContent).toBe(NOT_OPENED);
});

it('claims nothing about a website it could not ask about', async () => {
  answers({ message: 'You looked up a lot of websites today.' }, 429);
  show();
  type('post0.ai');
  await wait();
  await wait(60_000);

  expect(mark()).toBe('globe');
  expect(tick()).toBeNull();
  expect(said()).toBe('');
  expect(clear()).not.toBeNull();
  expect(asked()).toHaveLength(1);
});

it('takes back what it said as soon as the website is changed', async () => {
  show();
  type('post0.ai');
  await wait();

  type('post0.air');

  expect(mark()).toBe('globe');
  expect(tick()).toBeNull();
  expect(said()).toBe('');
});

it('empties the field and keeps the keyboard in it', async () => {
  answers({ reachable: false });
  show();
  type('post0.aii');
  await wait();

  fireEvent.click(clear()!);

  expect(input().value).toBe('');
  expect(document.activeElement).toBe(input());
  expect(mark()).toBe('globe');
  expect(clear()).toBeNull();
  expect(said()).toBe('');
});

it('shows where the keyboard is, whatever it says about the website', async () => {
  // outlines are off app-wide, so the box draws the ring
  const ringed = () =>
    input().parentElement!.className.split(' ').includes('focus-within:ring-2');
  show();
  expect(ringed()).toBe(true);

  type('post0.ai');
  await wait();
  expect(tick()).not.toBeNull();
  expect(ringed()).toBe(true);

  answers({ reachable: false });
  type('post0.aii');
  await wait();
  expect(said()).toBe(NOT_OPENED);
  expect(ringed()).toBe(true);
});

it('moves the keyboard to the field when the tick takes the place of clear', async () => {
  let answer!: () => void;
  api.request.mockImplementation(
    () =>
      new Promise((done) => {
        answer = () => done(reply({ reachable: true, icon: ICON }));
      })
  );
  show('shop.example');
  await wait(0);
  clear()!.focus();

  await act(async () => answer());
  await wait(0);

  expect(tick()).not.toBeNull();
  expect(document.activeElement).toBe(input());
});

it('leaves the keyboard where it is when it was not on clear', async () => {
  show('shop.example');
  await wait(0);

  expect(tick()).not.toBeNull();
  expect(document.activeElement).toBe(document.body);
});

it('never shows a late answer for a website that was changed since', async () => {
  // each request waits until it is answered by hand
  const waiting: ((body: unknown) => void)[] = [];
  api.request.mockImplementation(
    () =>
      new Promise((done) => {
        waiting.push((body) => done(reply(body)));
      })
  );
  const answer = async (at: number, body: unknown) => {
    await act(async () => waiting[at](body));
    await wait(0);
  };
  const found = { reachable: true, icon: ICON };
  const nothingSaid = () => {
    expect(mark()).toBe('spinner');
    expect(tick()).toBeNull();
    expect(said()).toBe('');
  };
  show();
  type('first.com');
  await wait();
  await answer(0, found);
  expect(mark()).toBe(ICON);

  type('second.com');
  await wait();
  nothingSaid();
  type('third.com');
  await wait();
  expect(asked()).toEqual(['first.com', 'second.com', 'third.com']);

  // the second answer arrives while the third name is being looked up
  await answer(1, found);
  nothingSaid();

  await answer(2, { reachable: false });
  expect(mark()).toBe('globe');
  expect(tick()).toBeNull();
  expect(said()).toBe(NOT_OPENED);
});

it('keeps what it said when an older answer comes in last', async () => {
  let late!: () => void;
  api.request.mockImplementationOnce(
    () =>
      new Promise((done) => {
        late = () => done(reply({ reachable: true, icon: ICON }));
      })
  );
  show();
  type('first.com');
  await wait();
  answers({ reachable: false });
  type('second.com');
  await wait();

  await act(async () => late());
  await wait(0);

  expect(tick()).toBeNull();
  expect(said()).toBe(NOT_OPENED);
});
