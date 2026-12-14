import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Post0PublicHome from '../../app/(app)/page';

describe('Public homepage', () => {
  it('explains channel availability and Google API use before sign-in', () => {
    const page = document.createElement('div');
    page.innerHTML = renderToStaticMarkup(<Post0PublicHome />);
    page.querySelectorAll('script').forEach((element) => element.remove());
    const text = page.textContent ?? '';
    expect(text).toContain(
      'TikTok, Instagram Reels, YouTube Shorts, Facebook Pages, Threads, LinkedIn and X'
    );
    expect(text).toContain('Where Pinterest is enabled');
    expect(text).toContain('Google APIs');
    expect(text).toContain('channel analytics');
    expect(text).toContain('non-consensual intimate imagery');
    expect(page.querySelector('a[href="/privacy"]')).toBeTruthy();
  });
});
