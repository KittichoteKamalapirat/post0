import { Metadata } from 'next';
import { ErrComponent } from '@post0/frontend/components/layout/err.component';
export const metadata: Metadata = {
  title: 'Error',
  description: '',
};
export default async function Page() {
  return <ErrComponent />;
}
