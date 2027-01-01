import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  assertLaunchpad,
  launchpadMetadata,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadPage } from '@post0/frontend/components/launchpad/launchpad.page';
import { LaunchpadProduct } from '@post0/frontend/components/launchpad/launchpad.product';
import {
  loadLaunchpad,
  loadLaunchpadVotes,
} from '@post0/frontend/components/launchpad/launchpad.load';
import type { LaunchpadProductView } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

type Props = { params: Promise<{ slug: string }> };

const loadProduct = (slug: string) =>
  loadLaunchpad<LaunchpadProductView & { open: boolean }>(
    `/products/${encodeURIComponent(slug)}`
  );

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  assertLaunchpad();
  const product = await loadProduct((await params).slug);
  return product
    ? {
        ...launchpadMetadata(product.name, product.tagline),
        openGraph: {
          title: product.name,
          description: product.tagline,
          images: [product.picture ?? product.logo ?? []].flat(),
        },
      }
    : {};
}

export default async function LaunchpadProductPage({ params }: Props) {
  assertLaunchpad();
  const { slug } = await params;
  const [product, { signedIn, voted }] = await Promise.all([
    loadProduct(slug),
    loadLaunchpadVotes(),
  ]);
  if (!product) {
    notFound();
  }
  return (
    <LaunchpadPage>
      <LaunchpadProduct
        product={product}
        voted={voted.includes(product.id)}
        signedIn={signedIn}
      />
    </LaunchpadPage>
  );
}
