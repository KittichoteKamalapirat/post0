import { describe, expect, it } from 'vitest';
import { verticalFeedFit } from './vertical-fit';

describe('verticalFeedFit', () => {
  it('fits a 9:16 video', () => {
    expect(verticalFeedFit({ width: 1080, height: 1920, video: true }, 'TikTok').status).toBe('fits');
  });
  it('fits an iPhone screen recording (1206x2622)', () => {
    expect(verticalFeedFit({ width: 1206, height: 2622, video: true }, 'TikTok').status).toBe('fits');
  });
  it('warns about bars for 4:5', () => {
    const fit = verticalFeedFit({ width: 1080, height: 1350, video: true }, 'TikTok');
    expect(fit.status).toBe('bars');
    expect(fit.message).toContain('wider than 9:16');
  });
  it('warns that landscape is not vertical', () => {
    const fit = verticalFeedFit({ width: 1920, height: 1080, video: true }, 'TikTok');
    expect(fit.status).toBe('bars');
    expect(fit.message).toContain('Not vertical');
  });
  it('flags very tall media as cropped', () => {
    expect(verticalFeedFit({ width: 600, height: 2000, video: false }, 'Instagram').status).toBe('cropped');
  });
});
