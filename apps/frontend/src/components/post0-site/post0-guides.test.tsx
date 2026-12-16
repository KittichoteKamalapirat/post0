import { renderToReadableStream } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import AutomationsGuide, {
  metadata,
} from '../../app/(app)/guides/social-media-automations/page';
import { POST0_GUIDES } from './post0-guides';

vi.mock('./site-account', () => ({
  getSiteAccount: async (): Promise<null> => null,
}));

it('connects the public automation guide to the tutorial and both settings', async () => {
  const path = '/guides/social-media-automations';
  const page = document.createElement('div');
  page.innerHTML = await new Response(
    await renderToReadableStream(<AutomationsGuide />)
  ).text();
  expect(metadata.alternates?.canonical).toBe(path);
  expect(page.querySelector('h1')?.textContent).toBe(
    POST0_GUIDES.find((guide) => '/guides/' + guide.slug === path)?.title
  );
  expect(page.querySelector('video[controls]')?.getAttribute('src')).toBe(
    '/post0/automations.mp4'
  );
  expect(
    page.querySelector('track[kind="captions"]')?.getAttribute('src')
  ).toBe('/post0/automations.vtt');
  expect(page.querySelector('figure a')?.getAttribute('href')).toBe(
    'https://youtu.be/Qz-LK9vLj6A'
  );
  for (const tab of ['autopost', 'plugs']) {
    expect(
      page.querySelector(`article a[href="/settings?tab=${tab}"]`)
    ).toBeTruthy();
  }
  for (const link of page.querySelectorAll('article a[href^="#"]')) {
    expect(page.querySelector(link.getAttribute('href')!)).toBeTruthy();
  }
});
