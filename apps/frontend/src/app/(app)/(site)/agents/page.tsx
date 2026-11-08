import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('- Agent'),
  description: '',
};

export default async function Page() {
  return redirect('/agents/new');
}
