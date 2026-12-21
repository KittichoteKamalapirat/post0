// Server-side PostHog events: what happens away from the browser (iOS, MCP,
// the public API, publishing in the orchestrator). Off unless POSTHOG_KEY is
// set, the same key the web app loads. Events are keyed by the Post0 user id,
// like PostHogIdentify in the frontend, so they land on the same person; only
// ids and short codes are sent, never an email, a name or a raw error.
//
// Like CustomerIoService it never throws and never rejects: an analytics
// outage must not break a sign-up, a post or a publish, so callers fire it
// without awaiting.
export class PostHogService {
  // Lets a caller skip the lookup of who to count an event on
  static enabled() {
    return !!process.env.POSTHOG_KEY;
  }

  private static host() {
    try {
      return new URL(process.env.FRONTEND_URL || '').host;
    } catch {
      return undefined;
    }
  }

  static async capture(
    distinctId: string | undefined,
    event: string,
    properties: Record<string, unknown> = {}
  ) {
    if (!PostHogService.enabled() || !distinctId) {
      return;
    }

    const host = (process.env.POSTHOG_HOST || 'https://us.i.posthog.com').replace(
      /\/$/,
      ''
    );

    try {
      const response = await fetch(`${host}/i/v0/e/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: process.env.POSTHOG_KEY,
          event,
          distinct_id: distinctId,
          timestamp: new Date().toISOString(),
          // the server's own address would place every person in its
          // data centre
          properties: {
            ...properties,
            $lib: 'post0-server',
            $geoip_disable: true,
            // dev and production share one PostHog project, and the test
            // account filter leaves dev.post0.ai out by its host
            ...(PostHogService.host() ? { $host: PostHogService.host() } : {}),
          },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        console.error(
          `PostHog rejected ${event}:`,
          response.status,
          await response.text()
        );
      }
    } catch (err) {
      console.error('PostHog request failed:', err);
    }
  }
}
