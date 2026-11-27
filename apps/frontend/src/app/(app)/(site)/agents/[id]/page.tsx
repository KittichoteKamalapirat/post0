import { Metadata } from 'next';
import { Agent } from '@post0/frontend/components/agents/agent';
import { AgentChat } from '@post0/frontend/components/agents/agent.chat';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('- Agent'),
  description: '',
};
export default async function Page() {
  return (
    <AgentChat />
  );
}
