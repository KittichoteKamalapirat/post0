# Post0 iOS 1.0 and web release audit

14 December 2026 | **Hold submission**

Fix guest deletion, verify the reviewer can unlock and restore Pro, and correct the TikTok consent screen before shipping. Keep Weekly out of this submission unless the live offering changes. Coordinate the public price change with RevenueCat Web Billing before deploying the new pricing page.

## Release evidence

The final reference is [main 7e60e9131](https://github.com/KittichoteKamalapirat/post0/tree/7e60e913163ca10175e0ec5795c4b352edb2a6cc). GitHub develop fb29f1940 differs only in AppIcon and AppIconDev PNGs. The open design/scandinavian-web checkout at c815ef99d includes uncommitted work, older Postiz paths and different quota logic. Do not use that tree to rebuild the candidate. The December 13 working-tree audit predates the combined release. Native and backend tests ran on e24190e83. The only subsequent changes were web pricing copy and comments. The web suite passed again on 7e60e9131.

The latest local archive at 00:13 Bangkok time has Post0 1.0 build 1, iOS 17 minimum, iPhone and iPad support, all four iPad orientations, production post0.ai URLs, Sign in with Apple entitlement and a privacy manifest. These checks do not establish the archive's exact Git commit or the build selected in App Store Connect. Railway production reported a successful deployment and a sandbox workspace setting. Its metadata did not identify a commit. No production data, purchases, provider connections, app code or submission settings were changed.

Evidence below is relative to main. I = apps/ios/Post0, W = apps/frontend/src/components, API = apps/backend/src/api/routes, DB = libraries/nestjs-libraries/src/database/prisma, F = apps/orchestrator/src/workflows/post-workflows. File numbers are starting lines. Findings describe source paths except where a live observation or test is specified.

## Release gates

| Finding | Evidence | Acceptance check |
|---|---|---|
| Guest accounts cannot be deleted | Get Started creates a server user and workspace. Guests can connect accounts. Settings hides deletion and the session rejects the request. I/App/Post0RootView.swift 270, 661, I/App/SettingsView.swift 136, I/Session/Post0Session.swift 231, 270, apps/backend/src/services/auth/auth.service.ts 211. | Start fresh, connect a test channel and delete without registering. Confirm removal of the guest identity, session, owned data and channel authorization. |
| Apple authorization and content cleanup | Native auth sends the identity token and nonce. Deletion removes the local identity mapping. No Apple token revocation found. Sign-out clears memory but leaves Application Support drafts. Some post and organization rows get deletion timestamps. Channel cleanup exists separately. I/Authentication/NativeAuthentication.swift 59, 94, I/App/LocalDraftStore.swift 72, I/App/AppModel.swift 434, API/users.controller.ts 348, DB/users/users.repository.ts 180, DB/integrations/integration.repository.ts 986, DB/organizations/organization.repository.ts 693. | Revoke Apple authorization, delete account-owned local files and prove server retention and purge behavior for media, text, drafts and queued jobs. Preserve other owners' workspaces. Do not assume soft deletion proves permanent erasure. |
| Weekly is missing from checkout | Live RevenueCat default offering has monthly and annual products, but no product in $rc_weekly. The Weekly review notes direct Apple to choose it. The preview and UI test render all three without StoreKit. I/App/Post0PaywallView.swift 35, I/App/Post0SubscriptionStore.swift 107, apps/ios/Post0UITests/Post0UITests.swift 4. | Submit Monthly and Yearly only with matching screenshots and instructions, or attach post0_pro_weekly and verify actual checkout. READY_TO_SUBMIT does not show which items were selected. |
| Sandbox purchase may leave review on Free | Production checks sandbox only for the designated workspace after a Free result. Railway has POST0_APPLE_SANDBOX_WORKSPACE_ID, but the reviewer identity and active workspace were not matched. Restore rechecks the same server. DB/post0/post0-access.service.ts 79, I/App/Post0SubscriptionStore.swift 150, 182. | Sign in using the exact review credentials. Verify the active workspace, purchase, sixth video access, relaunch, restore on a second install and web entitlement. Confirm a separate Free workspace stays Free. Avoid asking the reviewer to create a new workspace. |
| TikTok Direct Post consent | iOS preselects Self only, enables comments, Duet and Stitch, and offers a static audience list. A late preflight can reject those choices. Music and branded-content consent text is missing. Web uses creator options, requires audience selection and shows consent. I/Composer/ComposerState.swift 53, ComposerView.swift 459, I/Publishing/PublishingClient.swift 157, W/new-launch/providers/tiktok/tiktok.provider.tsx 148, 366, 594. | Load current creator info before review, require explicit visibility, start interactions off, disable unavailable controls, show applicable declarations. Check public, private, commercial and interaction-restricted accounts. This concerns app behavior under an approved integration. |

[Apple account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/) · [Apple review guidelines, 2.1(b)](https://developer.apple.com/app-store/review/guidelines/) · [TikTok content sharing requirements](https://developers.tiktok.com/docs/en/content-sharing-guidelines)

## Plans, money and quotas

| Plan | App Store US | App Store Thailand | Web US | Eligible trial |
|---|---:|---:|---:|---|
| Weekly, Apple SKU only, absent from offering | $4.99 | ฿199 | None | 3 days |
| Monthly | $14.99 | ฿499 | $19.99 | 7 days |
| Annual | $99.99 | ฿3,990 | $149.99 | 7 days |

**High risk at deployment.** PR #146 merged during the audit. It changed the static US price to $14.99 monthly and $99.99 annually, including a 44% savings claim. Only comments changed in the billing components. The checkout still reads RevenueCat prices. At 13:33 Bangkok time the public page and fresh RevenueCat Web Billing reads both returned $19.99 and $149.99. Deploying the new copy alone would advertise prices $5 and $50 below checkout. Change the web products in sync or keep the existing web prices in marketing. Compare the public page, signed-in plan selector and payment sheet for both periods before accepting payment.

Live RevenueCat Post0 product and store-state reads showed the three Apple SKUs ready to submit with review screenshots. The [public pricing page](https://post0.ai/pricing) showed the web amounts and a coming-soon notice. Label web and Apple prices separately. Update that notice when sales open. In the US the annual difference is $50. Both clients resolve Pro per workspace. The default free limit is five video batches per UTC publication month. Scheduling and unlimited connected channels are included. Drafts and photos do not use a video slot.

| Priority | Inconsistency and impact | Evidence and regression case |
|---|---|---|
| High | Web permits a signed-in member to pay but limits the billing management link to SUPERADMIN. Direct Stripe and RevenueCat Web Billing share a plan label. iOS only says web access is included. | W/billing/purchase-access.ts 3, post0.paywall.tsx 97, 225, 350, I/App/SettingsView.swift 274, DB/post0/post0-access.service.ts 74. Test a member who pays, then wants to cancel. Route to the actual billing provider. |
| High | Web deletion lacks the Apple renewal warning. Cancellation copy can overpromise for web payments without a direct subscription row. Shared workspaces survive when another owner remains. | W/settings/delete-account.component.tsx 48, I/App/SettingsView.swift 494, DB/users/users.service.ts 85, libraries/nestjs-libraries/src/services/payment/providers/revenuecat.provider.ts 80. Verify cancellation separately for each billing source. |
| High | Web promises ten destinations, including multiple accounts per platform. iOS supports seven providers and one account each. Picking a second Instagram account replaces the first. Two separate submissions can cost two slots. | W/post0-site/post0-site.config.ts 102, I/Composer/ComposerViewModel.swift 116, I/Domain/Models.swift 415, DB/post0/post0-batch.repository.ts 63. Test two Instagram accounts plus YouTube as one batch. |
| High | Plan expiry before dispatch can hold video six on iOS. The ordinary web, API and MCP workflow lacks the same dispatch check. Moving a Pro batch to an empty month can retain the original paid-only flag. | DB/post0/post0-batch.service.ts 140, post0-batch.repository.ts 113, DB/posts/posts.service.ts 1135, posts.repository.ts 451, F/post.workflow.post0.v1.1.2.ts 244. Schedule under Pro, move to the next month, expire, compare both origins. |
| High | All-safe provider rejections can release the native slot. Ordinary failed web posts continue to count until deleted. | DB/post0/post0-batch.repository.ts 43, 178, F/post.workflow.post0.v1.1.2.ts 429 and post.workflow.v1.1.2.ts 393. Compare all-failed with partial success. |
| Medium | Meters show the current UTC month even when the chosen future month is full. A paywall can appear beside unused slots. | API/post0-batches.controller.ts 17, W/billing/post0.paywall.tsx 110, I/App/Post0RootView.swift 537. Show the month that caused the rejection. |
| Medium | Date strings without offsets depend on the server time zone. The quota test passed in UTC and failed in Bangkok. Midnight on January 1 in Bangkok is 17:00 UTC on December 31. | DB/posts/posts.post0-quota.spec.ts 170, posts.service.ts 1481, 1845. Test explicit Z and +07:00 timestamps. Native sends ISO dates. This test alone does not demonstrate a production mischarge. |

Legacy Stripe policy risk is conditional. Railway production did not list STRIPE_PUBLISHABLE_KEY. If enabled, retest Free posts and drafts against the legacy zero limit in permissions.service.ts and subscriptions/pricing.ts before rollout.

## Composer and channel behavior

| Area | iOS vs web | Evidence |
|---|---|---|
| YouTube visibility, high | Private on iOS, public in the web form. Require an explicit choice or default both to private. | I/Composer/ComposerState.swift 61, W/new-launch/providers/youtube/youtube.provider.tsx 49, libraries/nestjs-libraries/src/integrations/social/youtube.provider.ts 624 |
| YouTube title | The first nonblank caption line becomes the title, capped at 100 UTF-16 units. The description keeps the full caption. Web has a separate title. | I/Domain/Models.swift 314, I/Publishing/SharedDraft.swift 154 |
| TikTok modes | Native uses Direct Post without automatic music. Web also offers Inbox and music. Inbox drafts require web. | I/Publishing/PublishingClient.swift 369, W/new-launch/providers/tiktok/tiktok.provider.tsx 396 |
| Instagram and Facebook | Native targets feed. Web offers extra placement and collaborator options. Instagram slide ratios are 0.8 to 1.91 on iOS. Web preview checks the first slide and server validation tolerates 0.79 to 1.92. | I/Publishing/PublishingClient.swift 353, I/Domain/Models.swift 252, W/new-launch/composer.rail.tsx 69, integrations/social/instagram.provider.ts 97 |
| LinkedIn, X and Threads | Native fixes LinkedIn carousel off and X replies to everyone. Web has extra controls and Threads closing replies. | I/Publishing/PublishingClient.swift 353, W/new-launch/providers/{linkedin,x,threads} provider files |
| Multilingual captions, high | Native and batch use UTF-16. Web X weights characters and links. 141 Japanese あ characters count as 282 on web. 167 Thai ก characters count as 501 bytes for Threads web. Native counts 141 and 167 respectively. Some X accounts get 4,000 on web versus 280 native. | I/Domain/Models.swift 334, DB/post0/post0-batch.service.ts 65, libraries/helpers/src/utils/count.length.ts 37, DB/posts/posts.service.ts 1386. Use one validator per provider. |
| Caption fidelity | Native shares one caption and needs media to publish. Web supports separate captions and text posts. Literal angle brackets can reach HTML formatting. A formatter check changed `I love <Shane>` to `I love <shane></shane>`. | I/Publishing/PublishingClient.swift 376, DB/post0/post0-batch.repository.ts 146, apps/orchestrator/src/activities/post.activity.ts 387 |
| Uploads | Native accepts up to ten converted photos at 10 MiB each. The web uploader caps images at 30 MiB while its dialog advertises 1 GB per photo. | I/Domain/Models.swift 238, I/Video/VideoStore.swift 235, W/media/media.component.tsx 651, new.uploader.tsx 69 |
| Pinterest | The web add flow can expose Pinterest when enabled. iOS silently drops it during decoding. A Pinterest-only workspace can appear empty. Production has configuration keys, effective availability unverified. | I/Domain/Models.swift 142, I/Publishing/PublishingClient.swift 297, W/new-layout/mobile.integration.tsx 18, integrations/integration.manager.ts 84 |
| Reconnect, high | iOS reconnect and finish setup start a provider-level connection. Web targets the existing account. A different account can be authorized while the original stays broken. | I/App/SettingsView.swift 434, I/App/AppModel.swift 347, W/channels/channels.component.tsx 133, API/no.auth.integrations.controller.ts 219. Test two accounts on the same provider. |
| Pause and disconnect | Onboarding can call a paused account disconnected and start OAuth. Settings can resume. Only web exposes individual removal. The FAQ promises disconnect at any time. | I/App/Post0RootView.swift 833, I/App/SettingsView.swift 415, W/launches/menu/menu.tsx 198 |

## Drafts, schedules and recovery

| Priority | Difference | Evidence |
|---|---|---|
| High | Held for billing appears as Failed in native history, which suggests checking channel connections. The server suggests rescheduling but edits require QUEUE. Web labels it Held. Give the user a safe retry after reactivation. | I/Publishing/PublishingClient.swift 617, I/App/PostsWorkspaceView.swift 574, W/launches/publication-status.ts 81, DB/posts/posts.repository.ts 392 |
| High | Web offers Edit and retry and Delete on failed native posts, then rejects both. A teammate can edit a web schedule while an equivalent native post can be creator-only. Native directs the teammate back to web. | W/launches/calendar.tsx 157, 262, 1933, DB/posts/posts.service.ts 625, posts.repository.ts 401 |
| Medium | Scheduled web captions can display HTML tags on iOS and exceed the raw length limit during a time-only edit. | W/new-launch/editor.tsx 1477, DB/posts/posts.service.ts 1054, 1123, I/Publishing/ScheduledPostSheet.swift 74. Round-trip a near-limit caption wrapped in paragraph tags. |
| Medium | Open native history can stay Scheduled after dispatch. Web polls due items. Native refreshes on foreground or manual action, with limited immediate polling and a 30-day window either side. Calendar month browsing is separate. | I/App/AppModel.swift 549, 779, I/Domain/Models.swift 55, W/launches/calendar.context.tsx 297, 323 |
| Scope | Basic shared draft editing, version checks and destination cancellation exist on both. Complex web drafts become read-only on iOS to protect alternate titles, inbox mode, threads, tags, covers, alt text, rich text and repeated providers. Recurring posts can collapse into one unconfirmed row. | I/Publishing/SharedDraft.swift 135, PublishingClient.swift 505, DB/post0/shared-draft.ts 218, W/launches/mobile-schedule.tsx 23 |

## Interface, disclosures and coverage

- The signed-in native fixture shows channel controls, support, replay, terms, privacy, sign-out and deletion. Guest controls differ. Apple, Google and browser email sign-in, workspace switching and plan access have native entry points. Web has broader profile, language, team, email preferences, developer and automation settings. Analytics and media library have web routes without equivalent native screens. Exposure depends on account and flags. No native notification inbox or push flow was found. See I/App/SettingsView.swift 112, W/settings/global.settings.tsx 18 and W/layout/settings.component.tsx 92.
- The archive photo permission sentence ends in a stray inverted exclamation mark and tab, and mentions only video. Correct the text in I/Resources/Info.plist. Native YouTube badges use some 16 to 19 point frames versus the web component's 20 pixel minimum. Compare rendered brand sizes before standardizing.
- Live [terms](https://post0.ai/terms) and [privacy](https://post0.ai/privacy) describe email deletion, omit the in-app path and do not fully describe Apple sign-in or RevenueCat billing. The app-level archive manifest lists no collected data types. Check the combined SDK report and App Store privacy answers against actual account, media, identifiers and purchases. The manifest alone cannot establish what was declared to Apple.
- The live [FAQ](https://post0.ai/faq) omits Pinterest and emphasizes video while photos, carousels and text drafts exist. Document web-only tools and native restrictions at the point of use.

## Verification record

| Check | Result |
|---|---|
| iPhone 17 Pro simulator, iOS 26.1, Debug fixtures | 150 unit tests passed. 23 of 24 UI tests passed together. Save and reopen draft failed because the button reference became invalid, then passed alone. Recheck on device. Reviewed captured Settings, trial preview, keyboard and schedule screens. |
| Backend and workflow Jest | 248 of 248 passed with TZ=UTC. 247 passed in Bangkok time. The failing case used a timestamp without an offset. |
| Frontend Vitest 4.1.12 | 78 of 78 passed across 16 files using the release config. Temporary dependencies supplied the pinned runner and backend SES package missing from the older checkout. |
| Public production checks | Pricing, FAQ, terms and privacy returned HTTP 200. Checked live RevenueCat products, package associations, store states and Railway setting names. |
| Remaining uncertainty | No real purchase, restore, provider authorization, publishing, destructive deletion, authenticated web walkthrough, physical device or iPad layout run. No claim of pixel parity, confirmed provider outcomes, or final App Store Connect submission contents. |

Before submitting, run the release build with the review account and a second workspace. Complete the release gates above, then round-trip a web draft on iPhone, schedule across a UTC month boundary, cancel one destination and confirm the other destination remains scheduled. Use private test accounts for any actual publication.
