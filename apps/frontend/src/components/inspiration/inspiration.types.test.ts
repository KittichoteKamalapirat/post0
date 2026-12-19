import { expect, it } from 'vitest';
import { extractUrl, webUrl } from './inspiration.types';

it('takes the link out of text shared with it', () => {
  expect(
    extractUrl('Check this out https://www.tiktok.com/@a/video/1?lang=en, wow!')
  ).toBe('https://www.tiktok.com/@a/video/1?lang=en');
  expect(extractUrl('  https://youtu.be/abc  ')).toBe('https://youtu.be/abc');
});

it('adds https:// to a link pasted without it, and finds none in plain words', () => {
  expect(extractUrl('instagram.com/reel/Cx1/')).toBe(
    'https://instagram.com/reel/Cx1/'
  );
  expect(extractUrl('just some words')).toBeNull();
  expect(extractUrl('')).toBeNull();
});

it('only trusts http and https links from saved data', () => {
  expect(webUrl('https://cdn.example.com/a.jpg')).toBe(
    'https://cdn.example.com/a.jpg'
  );
  expect(webUrl('javascript:alert(1)')).toBeNull();
  expect(webUrl('data:text/html,hi')).toBeNull();
  expect(webUrl('not a url')).toBeNull();
  expect(webUrl(null)).toBeNull();
});
