import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Cover } from './inspiration.cover';
import type { Inspiration } from './inspiration.types';

vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, string>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) => String(values?.[name])),
}));

const item = (extra: Partial<Inspiration>): Inspiration => ({
  id: 'v1',
  url: 'https://www.instagram.com/reel/Cx1/',
  platform: 'instagram-standalone',
  title: null,
  author: null,
  cover: null,
  note: null,
  usedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  channelIds: [],
  ...extra,
});

afterEach(cleanup);

it('shows the platform name on the plain tile when there is no cover or title', () => {
  render(<Cover item={item({})} />);

  expect(screen.getByText('Instagram video')).toBeTruthy();
  expect(screen.getByText('No preview available')).toBeTruthy();
});

it('falls back to the same tile, with the title, when the cover does not load', () => {
  const { container } = render(
    <Cover item={item({ title: 'Pasta', cover: 'https://cdn.example.com/a.jpg' })} />
  );
  expect(screen.queryByText('No preview available')).toBeNull();

  fireEvent.error(container.querySelector('img')!);

  expect(screen.getByText('Pasta')).toBeTruthy();
  expect(screen.getByText('No preview available')).toBeTruthy();
});

it('never loads a cover that is not an http or https link', () => {
  const { container } = render(
    <Cover item={item({ cover: 'javascript:alert(1)' })} />
  );

  expect(container.querySelector('img')).toBeNull();
  expect(screen.getByText('No preview available')).toBeTruthy();
});
