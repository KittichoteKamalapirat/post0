import { describe, expect, it } from 'vitest';
import { checkVideo } from './video-spec-checker';
import { POST0_VIDEO_SPECS } from './post0-video-specs';

const tiktok = POST0_VIDEO_SPECS.find((spec) => spec.id === 'tiktok')!;
const reels = POST0_VIDEO_SPECS.find((spec) => spec.id === 'reels')!;
const video = {
  name: 'clip.mp4',
  type: 'video/mp4',
  bytes: 10 * 1024 * 1024,
  seconds: 30,
  width: 1080,
  height: 1920,
};

describe('checkVideo', () => {
  it('passes a short vertical MP4', () => {
    expect(checkVideo(video, tiktok).every((check) => check.ok)).toBe(true);
  });

  it('does not say "Too long: 3 min (max 3 min)" for a clip a hair over the limit', () => {
    const [length] = checkVideo(
      { ...video, seconds: tiktok.maxSeconds + 0.03 },
      tiktok
    );
    expect(length.ok).toBe(false);
    expect(length.label).toBe('Too long: 3 min 1 s (max 3 min)');
  });

  it('skips the format check when the browser reports no MIME type', () => {
    const labels = checkVideo({ ...video, type: '' }, tiktok).map((c) => c.label);
    expect(labels.some((label) => label.startsWith('Format'))).toBe(false);
  });

  it('fails a Reel over 300 MB', () => {
    const labels = checkVideo({ ...video, bytes: 400 * 1024 * 1024 }, reels)
      .filter((check) => !check.ok)
      .map((check) => check.label);
    expect(labels).toEqual(['File too big: 400.0 MB (max 300 MB)']);
  });
});
