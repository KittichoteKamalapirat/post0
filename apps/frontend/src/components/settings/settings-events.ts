// Only use an already initialized, consent-managed PostHog client.
// Never pass captions, channel IDs, URLs, credentials or form values.
export function trackSetting(
  feature: string,
  action: 'opened' | 'saved' | 'used' | 'enabled' | 'disabled'
) {
  const client = (window as Window & {
    posthog?: { capture: (name: string, props: { feature: string }) => void };
  }).posthog;
  try {
    client?.capture('settings_' + action, { feature });
  } catch {
    // Analytics must never block a settings change.
  }
}
