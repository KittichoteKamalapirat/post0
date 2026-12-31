import {
  launchpadBadge,
  LaunchpadProductView,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { assertLaunchpad } from '@post0/frontend/components/launchpad/launchpad.chrome';
import { loadLaunchpad } from '@post0/frontend/components/launchpad/launchpad.load';

// The picture makers can put on their own site. It holds only words of ours,
// and gets the place once the week is over
export async function GET(
  _: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  assertLaunchpad();
  const product = await loadLaunchpad<
    LaunchpadProductView & { place: number | null }
  >(`/products/${encodeURIComponent((await params).slug)}`);
  if (!product) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(launchpadBadge(product.place), {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
