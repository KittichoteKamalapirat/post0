import { afterEach, expect, it, vi } from 'vitest';
import { trackSetting } from './settings-events';

afterEach(() => {
  vi.unstubAllGlobals();
  document.querySelector('meta[name=post0-analytics]')?.remove();
});

it('skips unconfigured analytics, unrecognized features and privacy opt-outs', () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  trackSetting('sets', 'opened');
  const meta = document.createElement('meta');
  meta.name = 'post0-analytics';
  meta.content = 'phc_test';
  document.head.append(meta);
  trackSetting('unexpected content', 'opened');
  vi.stubGlobal('navigator', { globalPrivacyControl: true });
  trackSetting('sets', 'opened');
  vi.stubGlobal('navigator', { doNotTrack: '1' });
  trackSetting('autopost', 'saved');
  expect(request).not.toHaveBeenCalled();
});
