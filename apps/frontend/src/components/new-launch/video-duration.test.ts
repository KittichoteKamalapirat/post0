import { describe, expect, it } from 'vitest';
import { formatVideoDuration } from './video-duration';

describe('formatVideoDuration', () => {
  it('formats short videos for the composer summary', () => {
    expect(formatVideoDuration(4)).toBe('0:04');
  });

  it('rounds fractional metadata up so the displayed duration is conservative', () => {
    expect(formatVideoDuration(4.01)).toBe('0:05');
  });

  it('formats account limits longer than one minute', () => {
    expect(formatVideoDuration(600)).toBe('10:00');
  });
});
