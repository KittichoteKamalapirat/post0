# Customer.io onboarding emails

Customer.io decides which onboarding email each person gets and when. Resend
still delivers the mail: it is set as Customer.io's custom SMTP server. The
backend (`libraries/nestjs-libraries/src/customer-io/customer-io.service.ts`)
sends people and events to Customer.io's Track API, so web and iPhone sign-ups
are both covered with no client SDK.

## What Post0 sends

Every call first creates or updates the person, keyed by the Post0 user id,
with `email` and (at sign-up) `created_at` and `signup_source` (`web` or `ios`).
iOS guests (placeholder `@guest.post0.invalid` addresses) are never sent.

| Event | When | Data |
|---|---|---|
| `signed_up` | A new account is created (web OAuth, email activation, iPhone Apple/Google) | `source`, `method` |
| `channel_connected` | A new channel is connected (not a reconnect); sent to every member of the workspace | `platform` |
| `post_scheduled` | A post is scheduled or published now from the web composer or the iPhone app | `source`, `type` (`schedule` or `now`), `channels` |

Content, media and channel tokens are never sent. The privacy policy lists
Customer.io and what it receives; update both together.

## Setup

1. In Customer.io, open Settings > Workspace Settings > API Credentials and copy
   the Track API **Site ID** and **API key**.
2. Set them on the Railway service (develop and production):
   `CUSTOMERIO_SITE_ID`, `CUSTOMERIO_API_KEY`, and `CUSTOMERIO_REGION=eu` only
   for an EU workspace. Without the keys the integration does nothing.
3. Send mail through Resend: Settings > Workspace Settings > Messaging > Email >
   Custom SMTP > Other SMTP, host `smtp.resend.com`, port `465`, username
   `resend`, password a Resend API key with sending access. The From address must
   be on a domain verified in Resend.

## Suggested first campaign

Trigger on `signed_up`, then:

1. Welcome email right away: what Post0 does and one link to connect a channel.
2. Wait 1 day. If no `channel_connected`, send "Connect your first account".
3. Wait until `post_scheduled` or 3 days. If none, send "Schedule your first post",
   with a link to the composer.
4. Exit as soon as `post_scheduled` happens.

An iPhone request retried with the same Idempotency-Key can send
`post_scheduled` twice, so build conditions as "has performed", not counts.
