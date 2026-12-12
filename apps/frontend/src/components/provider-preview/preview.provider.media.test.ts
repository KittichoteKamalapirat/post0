import { describe, expect, it } from 'vitest';
import { mapProviderPreviewPosts } from './preview.provider.media';

describe('mapProviderPreviewPosts', () => {
  it('forwards an uploaded MP4 into IntegrationContext media', () => {
    const value = mapProviderPreviewPosts([
      [{ path: 'https://media.example/video.mp4', thumbnail: 'poster.jpg' }],
    ]);

    expect(value[0]?.image).toEqual([
      {
        path: 'https://media.example/video.mp4',
        id: 'provider-preview-0-0',
      },
    ]);
  });

  it('returns an empty context value when there are no posts', () => {
    expect(mapProviderPreviewPosts()).toEqual([]);
  });
});
