import {
  post0SharePhoto,
  post0ShareImageResponse,
} from '@post0/frontend/components/post0-site/post0-share-image';
import { post0Art } from '@post0/frontend/components/post0-site/post0-art';

// Default share image for post0.ai pages, served at /og.png. post0PageMetadata
// points every marketing page at it. A route with a file extension skips the
// auth proxy, so social networks can fetch it signed out.
export const dynamic = 'force-static';

export async function GET() {
  const art = post0Art('og/site');
  return post0ShareImageResponse({
    photo: art && (await post0SharePhoto(art.src)),
    headline: 'Upload once. Publish across your channels.',
    subline:
      'For solo creators. Now or later, with every platform’s settings checked.',
  });
}
