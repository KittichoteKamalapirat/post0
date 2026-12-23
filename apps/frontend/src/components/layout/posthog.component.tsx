'use client';

import Script from 'next/script';
import { FC, useEffect } from 'react';
import { useUser } from '@post0/frontend/components/layout/user.context';

// PostHog product analytics, on when POSTHOG_KEY is set. Every visit keeps
// its first referrer and UTM tags ($initial_* properties); identifying the
// signed-in user attaches them to the account, which is how we see where
// signups come from. Only the user id is sent, never the email or name.

type PostHog = {
  identify: (id: string) => void;
  capture: (event: string, properties?: Record<string, unknown>) => void;
};

const posthog = () =>
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as { posthog?: PostHog }).posthog as
        | PostHog
        | undefined);

// Analytics must never break a page: a failed call is dropped.
const safely = (call: (client: PostHog) => void) => {
  try {
    const client = posthog();
    if (client) call(client);
  } catch (err) {}
};

export const capturePostHogEvent = (
  event: string,
  properties?: Record<string, unknown>
) => safely((client) => client.capture(event, properties));

export const PostHogIdentify: FC = () => {
  const user = useUser();
  useEffect(() => {
    // an admin viewing someone else's account must not merge the two people
    if (!user?.id || user.impersonate) return;
    safely((client) => client.identify(user.id));
  }, [user?.id, user?.impersonate]);
  return null;
};

export const PostHogComponent: FC<{ apiKey?: string; host?: string }> = ({
  apiKey,
  host,
}) => {
  if (!apiKey) {
    return null;
  }
  // The official loader snippet, which queues calls until the library loads.
  // The id must not be "posthog": an element id becomes a window global, so
  // the snippet's `window.posthog || []` would pick up this <script> element
  // instead of a queue, and an early identify() would throw.
  return (
    <Script id="posthog-init" strategy="afterInteractive">
      {`
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once unregister identify alias set_config reset opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing get_distinct_id get_property".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    posthog.init(${JSON.stringify(apiKey)}, {
      api_host: ${JSON.stringify(host || 'https://us.i.posthog.com')},
      person_profiles: 'identified_only',
      disable_session_recording: true,
    });
  `}
    </Script>
  );
};
