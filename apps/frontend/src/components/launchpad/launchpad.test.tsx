import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LaunchpadMine } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { LaunchpadMineList } from './launchpad.mine';
import { LaunchpadNew } from './launchpad.new';
import { LaunchpadProduct } from './launchpad.product';
import { LaunchpadTape } from './launchpad.tape';
import { LaunchpadVote } from './launchpad.vote';
import { LaunchpadWeekList } from './launchpad.week';

const request = vi.hoisted(() => vi.fn());
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('@post0/frontend/components/public-api/public.component', () => ({
  getMcpUrl: (base: string) => `${base}/mcp`,
}));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  useSearchParams: () => new URLSearchParams('new=tidemark'),
}));

const PRODUCT = {
  id: 'p1',
  slug: 'tidemark',
  url: 'https://tidemark.app/',
  name: 'Tidemark',
  tagline: 'Tells surfers the best hour to go out',
  description: 'You pick your beaches once.',
  logo: null as string | null,
  picture: null as string | null,
  categories: ['Health'],
  price: 'freemium',
  makerName: 'Mara Lind',
  makerX: 'mara',
  storeUrl: null as string | null,
  videoUrl: null as string | null,
  offer: null as string | null,
  story: null as string | null,
  week: '2031-01-06',
  votes: 3,
};
const WEEK = {
  week: '2031-01-06',
  thisWeek: '2031-01-06',
  lastWeek: '2030-12-30',
  open: true,
  products: [PRODUCT],
};

const answer = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status });
const goTo = vi.fn();

beforeEach(() => {
  request.mockReset();
  goTo.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('location', {
    origin: 'https://launch.test',
    set href(value: string) {
      goTo(value);
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const vote = (props: object = {}) =>
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <LaunchpadVote
        product={PRODUCT}
        voted={false}
        signedIn
        path="/"
        {...props}
      />
    </SWRConfig>
  );
const button = (name: RegExp) => screen.getByRole('button', { name });

it('turns an upvote on and off', async () => {
  request.mockImplementation(async (_, { method }) =>
    answer({ votes: method === 'POST' ? 5 : 4 })
  );
  vote();
  fireEvent.click(button(/^Upvote Tidemark, 3 votes/));
  await waitFor(() => button(/^Remove your upvote from Tidemark, 5 votes/));
  fireEvent.click(button(/^Remove/));
  await waitFor(() => button(/^Upvote Tidemark, 4 votes/));
  expect(request.mock.calls.map(([, { method }]) => method)).toEqual([
    'POST',
    'DELETE',
  ]);
});

it('takes the vote back when the server says no', async () => {
  request.mockResolvedValue(
    answer({ message: 'Voting for this week is over.' }, 400)
  );
  vote();
  fireEvent.click(button(/^Upvote/));
  await screen.findByText('Voting for this week is over.');
  button(/^Upvote Tidemark, 3 votes/);
});

it('asks to sign in first, and counts the vote on the way back', async () => {
  vote({ signedIn: false });
  fireEvent.click(button(/^Upvote/));
  expect(goTo).toHaveBeenCalledWith('/api/auth/launchpad?path=%2F');
  expect(request).not.toHaveBeenCalled();
  cleanup();

  request.mockResolvedValue(answer({ votes: 4 }));
  vote();
  await waitFor(() => button(/^Remove your upvote from Tidemark, 4 votes/));
  cleanup();
  vote();
  expect(request).toHaveBeenCalledTimes(1);
});

it('shows a week, open or over', () => {
  render(<LaunchpadWeekList shown={WEEK} voted={['p1']} signedIn />);
  screen.getByRole('heading', { name: 'Launching this week' });
  screen.getByText(/Voting ends on Sunday 12 January/);
  screen.getByText('Health · Free plan');
  screen.getByText('1. Tidemark');
  expect(button(/^Remove/).getAttribute('aria-pressed')).toBe('true');
  cleanup();

  render(
    <LaunchpadWeekList
      shown={{ ...WEEK, week: '2030-12-30', open: false }}
      voted={[]}
      signedIn
    />
  );
  screen.getByRole('heading', { name: 'Last week' });
  expect(screen.queryByRole('button')).toBeNull();
  cleanup();

  render(
    <LaunchpadWeekList
      shown={{ ...WEEK, products: [] }}
      voted={[]}
      signedIn={false}
    />
  );
  screen.getByText(/The next one is 13 January/);
});

it('marks the links a maker wrote', () => {
  render(
    <LaunchpadProduct
      product={{ ...PRODUCT, open: true }}
      voted={false}
      signedIn
    />
  );
  for (const name of ['Visit site', 'Mara Lind']) {
    expect(screen.getByRole('link', { name }).getAttribute('rel')).toBe(
      'ugc noopener'
    );
  }
});

it('fills in the form from a link and launches it', async () => {
  request.mockResolvedValueOnce(
    answer({
      url: 'https://tidemark.app/',
      name: 'Tidemark',
      tagline: 'Tells surfers the best hour',
      description: 'You pick your beaches once.',
      logo: 'https://tidemark.app/touch.png',
      picture: null,
      categories: [],
      price: '',
    })
  );
  render(<LaunchpadNew signedIn mcpBase="https://post0.test/api" />);
  // a page that names no price leaves the one the maker picked
  fireEvent.click(screen.getByRole('button', { name: 'By hand' }));
  fireEvent.click(screen.getByRole('button', { name: 'Free' }));
  fireEvent.click(screen.getByRole('button', { name: 'From a link' }));
  fireEvent.change(screen.getByLabelText('Your website or store link'), {
    target: { value: 'tidemark.app' },
  });
  fireEvent.click(button(/^Fill in the form/));
  await screen.findByText(/We filled this in from/);
  expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe(
    'Tidemark'
  );

  fireEvent.click(button(/^Launch next Monday/));
  screen.getByText('Pick a category.');
  for (const name of ['AI', 'Design', 'Money', 'Food']) {
    fireEvent.click(screen.getByRole('button', { name }));
  }
  request.mockResolvedValueOnce(answer({ slug: 'tidemark' }));
  fireEvent.click(button(/^Launch next Monday/));
  await waitFor(() => expect(goTo).toHaveBeenCalledWith('/mine?new=tidemark'));
  expect(JSON.parse(request.mock.calls[1][1].body)).toMatchObject({
    name: 'Tidemark',
    logo: 'https://tidemark.app/touch.png',
    categories: ['AI', 'Design', 'Food'],
    price: 'free',
  });
});

it('keeps the form while the person signs in, and says what is wrong', async () => {
  render(<LaunchpadNew signedIn={false} mcpBase="https://post0.test/api" />);
  fireEvent.click(screen.getByRole('button', { name: 'By hand' }));
  for (const [label, value] of [
    ['Website or store link', 'tidemark.app'],
    ['Name', 'Tidemark'],
    ['What it does, in one line', 'Tells surfers the best hour'],
    ['Description', 'Too short'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'AI' }));
  fireEvent.click(screen.getByRole('button', { name: 'Paid' }));
  fireEvent.click(button(/^Sign in to launch/));
  expect(goTo).toHaveBeenCalledWith('/api/auth/launchpad?path=%2Fnew');
  cleanup();

  request.mockResolvedValue(
    answer({ message: ['Say a little more in the description'] }, 400)
  );
  render(<LaunchpadNew signedIn mcpBase="https://post0.test/api" />);
  fireEvent.click(button(/^Launch next Monday/));
  await screen.findByText('Say a little more in the description');
});

it('shows the launch, its posts and, to an admin, everything coming up', async () => {
  const mine: LaunchpadMine = {
    products: [{ ...PRODUCT, state: 'waiting' }],
  };
  request.mockImplementation(async () => answer(mine));
  const list = (admin: boolean) =>
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <LaunchpadMineList admin={admin} />
      </SWRConfig>
    );
  list(false);
  await screen.findByRole('heading', {
    name: 'Tidemark launches on 6 January',
  });
  fireEvent.click(screen.getByRole('button', { name: 'Threads' }));
  expect(
    screen.getByLabelText<HTMLTextAreaElement>('Threads post').value
  ).toContain('https://launch.test/tidemark');
  expect(screen.queryByText('Everything coming up')).toBeNull();

  // taking it down needs a second press
  fireEvent.click(screen.getByRole('button', { name: 'Take down' }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Yes, take it down' }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith('/launchpad/products/p1', {
      method: 'DELETE',
    })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(goTo).toHaveBeenCalledWith('/'));
  expect(request).toHaveBeenCalledWith('/user/logout', { method: 'POST' });
  cleanup();

  list(true);
  await screen.findByText('Everything coming up');
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith('/launchpad/products/p1/review', {
      method: 'PUT',
      body: '{"hidden":true}',
    })
  );
});

it('offers a badge for a product that has a page, and not before', async () => {
  const list = (state: LaunchpadMine['products'][number]['state']) => {
    request.mockImplementation(async () =>
      answer({ products: [{ ...PRODUCT, state }] })
    );
    return render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <LaunchpadMineList admin={false} />
      </SWRConfig>
    );
  };
  list('waiting');
  await screen.findByText('Your launch posts are ready');
  expect(screen.queryByText('A badge for your site')).toBeNull();
  cleanup();

  list('over');
  await screen.findByText('A badge for your site');
  expect(screen.queryByText('Your launch posts are ready')).toBeNull();
  expect(
    screen.getByLabelText<HTMLTextAreaElement>('Code of the badge').value
  ).toBe(
    '<a href="https://launch.test/tidemark"><img src="https://launch.test/tidemark/badge.svg" alt="Launched on Launchcoco" width="198" height="56"></a>'
  );
});

it('slides every product by, with the votes of the moment', async () => {
  request.mockResolvedValue(answer({ votes: 9 }));
  const { container } = render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <LaunchpadTape products={[PRODUCT]} />
      <LaunchpadVote product={PRODUCT} voted={false} signedIn path="/" />
    </SWRConfig>
  );
  const items = () => [...container.querySelectorAll('.launchpad-tape > span')];
  // enough of one product for a wide screen, in two equal halves
  expect(items()).toHaveLength(80);
  fireEvent.click(button(/^Upvote/));
  await waitFor(() =>
    expect(items().every((item) => item.textContent!.endsWith('9'))).toBe(true)
  );
  cleanup();
  expect(render(<LaunchpadTape products={[]} />).container.innerHTML).toBe('');
});
