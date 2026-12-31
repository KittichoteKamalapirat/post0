import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderToReadableStream } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import Post0PublicHome from '../../app/(app)/page';

import { getSiteAccount } from './site-account';

vi.mock('./site-account', () => ({ getSiteAccount: vi.fn(async () => null) }));
const userAgent = vi.hoisted(() => ({ value: '' }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'user-agent': userAgent.value }),
}));

const renderHome = async () => {
  const html = await renderToReadableStream(await Post0PublicHome());
  return new Response(html).text();
};

describe('Public homepage', () => {
  it('keeps the homepage available with dashboard and profile links', async () => {
    vi.mocked(getSiteAccount).mockResolvedValue({
      admin: false,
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
  it('links each directory once in the server HTML, without nofollow', async () => {
    const page = document.createElement('div');
    page.innerHTML = await renderHome();
    for (const href of [
      'https://fazier.com',
      'https://twelve.tools',
      'https://startupfa.me',
      'https://www.betterlaunch.co/product/post0',
      'https://tools.launchllama.co/products/post0',
      'https://launchtory.com/projects/post0-ai',
      'https://applauncher.dev/apps/post0/',
    ]) {
      const links = page.querySelectorAll(`footer a[href="${href}"]`);
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute('rel')).toBe('noopener');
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
    expect(about?.querySelector('a[href="/privacy"]')).toBeTruthy();
    expect(text).toContain(
      'does not generate or edit images or videos with AI'
    );
    expect(text).toContain(
      'does not use Google APIs to create, alter or distribute AI-generated content'
    );
    expect(text).toContain(
      'Our Terms forbid posting intimate or sexual imagery'
    );
    expect(page.querySelector('footer a[href="/terms"]')).toBeTruthy();
  });
  it('answers in the page text what its structured data says', async () => {
    const page = document.createElement('div');
    page.innerHTML = await renderHome();
    const graph = JSON.parse(
      page.querySelector('script[type="application/ld+json"]')?.textContent ??
        '{}'
    )['@graph'];
    page.querySelectorAll('script').forEach((element) => element.remove());
    const faq = graph.find(
      (node: { '@type': string }) => node['@type'] === 'FAQPage'
    );
    expect(faq.mainEntity.length).toBe(7);
    for (const item of faq.mainEntity) {
      expect(page.textContent).toContain(item.name);
      expect(page.textContent).toContain(item.acceptedAnswer.text);
    }
  });
  it('only points images at files that exist in public/', async () => {
    const page = document.createElement('div');
    page.innerHTML = await renderHome();
    const sources = [...page.querySelectorAll('img')]
      .map((image) => image.getAttribute('src') ?? '')
      .filter((src) => src.startsWith('/') && !src.startsWith('/_next'));
    expect(sources.length).toBeGreaterThan(0);
    const missing = sources.filter(
      (src) => !existsSync(join(__dirname, '../../../public', src))
    );
    expect(missing).toEqual([]);
  });
  it('links every compared price to the pricing page it came from', async () => {
    const page = document.createElement('div');
    page.innerHTML = await renderHome();
    const rows = page.querySelectorAll('#compare tbody tr');
    expect(rows.length).toBe(6);
    expect(
      page.querySelectorAll('#compare tbody a[href^="https://"]').length
    ).toBe(5);
  });
  it('shows the App Store badge with a campaign link and Apple credit', async () => {
    const page = document.createElement('div');
    page.innerHTML = await renderHome();
    const badges = page.querySelectorAll('a[href*="apps.apple.com"]');
    expect(badges.length).toBe(2);
    expect(badges[0].getAttribute('href')).toContain('pt=125566149&ct=web_');
    expect(page.textContent).toContain('Post0 for iPhone');
    expect(page.textContent).toContain('App Store is a service mark');
    expect(page.textContent).toContain('Try Post0 free');
  });
  it('leads with the App Store on iPhone and hides the badge on Android', async () => {
    try {
      userAgent.value =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15';
      const iPhone = document.createElement('div');
      iPhone.innerHTML = await renderHome();
      expect(iPhone.textContent).toContain('Or try Post0 free on the web');
      userAgent.value = 'Mozilla/5.0 (Linux; Android 16; Pixel 10)';
      const android = document.createElement('div');
      android.innerHTML = await renderHome();
      expect(android.querySelector('a[href*="apps.apple.com"]')).toBeNull();
    } finally {
      userAgent.value = '';
    }
  });
});
