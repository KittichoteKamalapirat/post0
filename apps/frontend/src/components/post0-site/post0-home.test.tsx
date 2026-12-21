import { renderToReadableStream } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import Post0PublicHome from '../../app/(app)/page';

import { getSiteAccount } from './site-account';

vi.mock('./site-account', () => ({ getSiteAccount: vi.fn(async () => null) }));

const renderHome = async () => {
  const html = await renderToReadableStream(await Post0PublicHome());
  return new Response(html).text();
};

describe('Public homepage', () => {
  it('keeps the homepage available with dashboard and profile links', async () => {
    vi.mocked(getSiteAccount).mockResolvedValue({
      initial: 'S',
      dashboard: '/launches',
    });
    try {
      const page = document.createElement('div');
      page.innerHTML = await renderHome();
      expect(
        page.querySelector('header a[href="/launches"]')?.textContent
      ).toBe('Dashboard');
      expect(page.querySelector('header a[href="/profile"]')?.textContent).toBe(
        'S'
      );
      expect(page.textContent).toContain('Open dashboard');
      expect(page.querySelector('a[href="/auth/login"]')).toBeNull();
    } finally {
      vi.mocked(getSiteAccount).mockResolvedValue(null);
    }
  });
  it('explains channel availability and Google API use before sign-in', async () => {
    const page = document.createElement('div');
    page.innerHTML = await renderHome();
    expect(page.querySelector('header a[href="/auth/login"]')).toBeTruthy();
    page.querySelectorAll('script').forEach((element) => element.remove());
    const text = page.textContent ?? '';
    expect(text).toContain(
      'TikTok, Instagram Reels, YouTube Shorts, Facebook Pages, Threads, LinkedIn, X and Pinterest'
    );
    expect(text).toContain('Choose a board');
    expect(text).toContain('Google APIs');
    expect(text).toContain('channel analytics');
    expect(text).toContain('non-consensual intimate imagery');
    expect(page.querySelector('a[href="/privacy"]')).toBeTruthy();
    const about = page.querySelector('section#about');
    expect(about?.textContent).toContain(
      'social media publishing and scheduling app'
    );
    expect(about?.textContent).toContain(
      'does not generate or edit images or videos with AI'
    );
    expect(about?.querySelector('a[href="/terms"]')).toBeTruthy();
    expect(about?.querySelector('a[href="/privacy"]')).toBeTruthy();
  });
});
