import { continueAsNew, proxyActivities, sleep } from '@temporalio/workflow';
import { IntegrationsActivity } from '@post0/orchestrator/activities/integrations.activity';

const {
  getChannelsForInformationRefresh,
  refreshChannelInformation,
  eraseDeletedChannels,
} = proxyActivities<IntegrationsActivity>({
  startToCloseTimeout: '10 minute',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// Keeps stored channel data fresh and erased: platform policies (YouTube API
// Services) require refreshing channel details at least every 30 days and
// deleting the data of disconnected channels.
export async function channelInformationWorkflow() {
  await eraseDeletedChannels();

  const channels = await getChannelsForInformationRefresh();
  for (const channel of channels) {
    await refreshChannelInformation(channel.organizationId, channel.id);
  }

  await sleep('7 days');

  // A new run per cycle keeps the history small
  return await continueAsNew<typeof channelInformationWorkflow>();
}
