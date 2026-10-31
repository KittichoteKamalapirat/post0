# Post0 entitlements and first free batch

## Product rule

The first **successful** immediate video batch is free for up to three connected Instagram, TikTok, and YouTube accounts. Scheduling and every later batch require the active `pro` RevenueCat entitlement. The pre-auth paywall can be skipped to use the free batch. Canceling renewal does not revoke access: publishing stays available through the entitlement's actual expiration. A queued post requires an active entitlement again **at dispatch**, even if it was active when scheduled.

## Server boundary

Keep Post0 access separate from the existing Postiz web and Stripe subscription system. Add a dedicated authenticated Post0 batch endpoint (`POST /post0/video-batches`) that accepts one idempotency key, media reference, up to three destinations, and `now` or `schedule`. Validate that every destination belongs to the authenticated organization and uses a Post0-supported platform. Route the iOS composer through this endpoint so all destinations share one batch ID. Keep drafts free to save. Gate the Post0 ChatGPT/MCP create tool at its own entry point with the same access service; its `schedule` and `now` modes need Pro, while `draft` may remain free. Neither client headers nor a request field may assert paid status.

Persist Post0 provenance on each created post (for example a `POST0` creation method plus batch ID). The orchestrator must check access for **only** these marked posts just before calling a social provider. Do not infer Post0 ownership from the ordinary organization, a cookie, or the presence of Stripe keys: native sign-in currently creates an ordinary Postiz organization and shared `PostsService.createPost` serves web, API, MCP, and autopost callers. Preserve the existing Postiz workflow for all unmarked posts.

Implement Controller → access/batch Service → Repository. A database migration should add the Post0 batch/free-use record and provenance fields; do not repurpose the existing Stripe `Subscription` row. Keep the Post0 feature behind explicit server configuration until the new route, database migration, and RevenueCat credentials are deployed together.

## RevenueCat verification and identity

Initialize the iOS SDK anonymously before sign-in so the offer and purchase can appear before auth. After authentication, call RevenueCat `logIn` with a stable backend user ID, then let the backend query RevenueCat for that ID and reconcile the verified `pro` entitlement. A pre-auth purchase remains pending in the UX until this verification succeeds. RevenueCat alias/transfer behavior depends on project settings, so test anonymous purchase → sign-in, restore, sign-out → another account, and account switching; never grant access from a client-submitted boolean or unverified anonymous ID.

Use a server-only RevenueCat **v2 secret key** for `GET /projects/{project_id}/customers/{customer_id}/active_entitlements`. Keep the public SDK key in the app and the secret key only in server configuration. Bind the verified customer to the authenticated user and an authorized organization; choose and persist an explicit organization owner/payer mapping because users may belong to several organizations. Reject a mismatch or transfer until reverified. Cache verified entitlement expiration for brief availability, but refresh on create and dispatch; if verification cannot establish active access at dispatch, defer safely rather than publish. Never use `willRenew` or cancellation state as the access test. Use entitlement activity and expiration time.

Receive RevenueCat webhooks on a dedicated authenticated endpoint. Verify the configured webhook authorization, restrict the project/app/environment, deduplicate event IDs, and handle out-of-order delivery by reconciling the customer's current active entitlements through the RevenueCat API rather than applying event order directly. Reconcile renewal, expiration, billing failure, cancellation, refund, and transfer events. A `CANCELLATION` event alone must not revoke a still-active paid period. Do not log secrets, receipts, or access tokens.

## Atomic free batch

Store one free-batch claim per organization, with its idempotency key, batch ID, requested destinations, and state. Reserve the claim and create all child posts in one transaction guarded by a unique organization constraint. Retrying the same idempotency key returns the same batch. A concurrent different key cannot reserve a second free batch. A batch is consumed after its first confirmed successful provider publication; if all destinations fail before any success, release it for a retry. Partial success consumes the allowance, while retries of failed destinations in that same batch remain attached to its original claim and cannot add new destinations. The maximum is three distinct supported destinations, not three separate free requests.

The existing iOS client posts destinations one by one, and the shared repository gives each call a separate group. It must switch to the batch endpoint before the free-batch promise can be enforced accurately. Media ingestion can remain separate, but its upload is not the free batch. A lost create response must be recoverable by idempotency key; a lost provider response is unknown and cannot be treated as a failure eligible for another free batch until reconciled.

## Scheduling and dispatch

Creating or rescheduling a Post0 scheduled batch requires verified active Pro. At the scheduled dispatch time, recheck verified entitlement before any external posting. If renewal was canceled but `pro` remains active through the paid-through date, publish. If expired, refunded, transferred away, or unverifiable, do not call the provider; record a distinct blocked state and notify the creator. On reactivation, offer an explicit reschedule or retry. Avoid labeling an entitlement block as an ordinary provider error or deleting the queued content. Check again for retries that cross the expiry boundary.

## Verification cases

- Free first batch succeeds on one, two, or three supported destinations and consumes exactly one allowance; all-fail releases it; partial-fail retains same-batch retry access.
- Duplicate and concurrent create requests cannot make a second free batch; lost responses recover the original batch.
- Schedule and second batch reject inactive Pro from iOS and MCP, including direct API calls; drafts stay available.
- Trial purchase before auth grants access only after signed-in server verification; restore and transfer cannot grant another user's organization access.
- Cancellation with future expiration still allows creation and dispatch; expiration before dispatch blocks posting; renewal restores it.
- Webhook duplicates/out-of-order events do not regress access, and RevenueCat timeout never creates a paid grant.
- Existing Postiz web, public API, autopost, and Stripe subscriptions behave exactly as before.

RevenueCat references: [customer identity](https://www.revenuecat.com/docs/customers/identifying-customers), [active entitlements API](https://www.revenuecat.com/docs/api-v2/customer/resources), [API key scope](https://www.revenuecat.com/docs/projects/authentication), [webhook events](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields).
