import { Metadata } from 'next';
import { Agent } from '@post0/frontend/components/agents/agent';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('- Agent'),
  description: 'agents',
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Agent>{children}</Agent>;
}
