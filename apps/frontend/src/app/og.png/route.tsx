import { post0ShareImageResponse } from '@gitroom/frontend/components/post0-site/post0-share-image';

// Default share image for post0.ai pages, served at /og.png. post0PageMetadata
// points every marketing page at it. A route with a file extension skips the
// auth proxy, so social networks can fetch it signed out.
export const dynamic = 'force-static';

export function GET() {
  return post0ShareImageResponse({
    headline: 'Post one video to TikTok, Reels and Shorts.',
    subline:
      'For solo creators. Now or later, with every platform’s settings checked.',
  });
}
