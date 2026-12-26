import { afterEach, expect, it, vi } from 'vitest';
import Page, { metadata } from '../../app/(app)/(site)/seo/page';
import { Seo } from './seo';

vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('./seo', () => ({ Seo: (): null => null }));

afterEach(() => vi.unstubAllEnvs());

it.each(['', 'false', '1'])('is not found when the switch is %j', (value) => {
  vi.stubEnv('POST0_SEO_ENABLED', value);

  expect(() => Page()).toThrow('NOT_FOUND');
});

it('is titled for all its tools', () => {
  expect(metadata.title).toMatch(/\bSEO\b/);
});

it('renders the page when the switch is on', () => {
  vi.stubEnv('POST0_SEO_ENABLED', 'true');

  expect(Page().type).toBe(Seo);
});
