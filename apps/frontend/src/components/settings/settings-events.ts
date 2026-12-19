// Only these product labels can leave the browser. Never send form values,
// page URLs, account details, or workspace identifiers.
const features = new Set([
  'global_settings',
  'plan',
  'teams',
  'sets',
  'signatures',
  'autopost',
  'plugs',
  'apps',
  'agents',
  'webhooks',
]);
let visit: string | undefined;

export function trackSetting(
  feature: string,
  action: 'opened' | 'saved' | 'used' | 'enabled' | 'disabled'
) {
  if (typeof window === 'undefined' || !features.has(feature)) return;
  if (
    navigator.doNotTrack === '1' ||
    ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl)
  )
    return;
  const token = document.querySelector<HTMLMetaElement>(
    'meta[name="post0-analytics"]'
  )?.content;
  if (!token) return;
  try {
    // Use PostHog's public capture API with an in-memory ID for this visit.
    // No cookies, page autocapture, referrer, session replay or person profile.
    visit ??= crypto.randomUUID();
    void fetch('https://us.i.posthog.com/i/v0/e/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: JSON.stringify({
        api_key: token,
        distinct_id: visit,
        event: 'settings_' + action,
        properties: { feature, $process_person_profile: false },
      }),
    }).catch(() => undefined);
  } catch {
    // Analytics must never block a settings change.
  }
}
