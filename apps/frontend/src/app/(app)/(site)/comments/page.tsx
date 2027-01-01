import { Comments } from '@post0/frontend/components/comments/comments';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('Comments'),
  description: '',
};

export default function Page() {
  if (process.env.POST0_COMMENTS_ENABLED !== 'true') {
    notFound();
  }
  return <Comments />;
}
