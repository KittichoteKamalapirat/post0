# Post0 iOS and web parity audit

13 December 2026 · MVP 1

**Release decision — reconcile the two backends first.** The iPhone app in this checkout expects draft, calendar and multi-photo operations that the newer web branch does not expose. The newer web branch includes the monthly video allowance that the older iOS branch lacks. Deploying either snapshot alone risks a regression.

## What was inspected

- **iOS** means the working tree under `apps/ios/Postiz/` on `design/scandinavian-web`, based on `c815ef99d`. This includes local edits. The account and channel HTML prototype is separate from the shipping SwiftUI views.
- **Web** means the local snapshot of `origin/develop` at `e6a447e71` from 12 December. This is the newer web composer, pricing and channels implementation. The web files in the iOS checkout predate that implementation. Web component paths below start at `apps/frontend/src/components/`. Route inventory comes from `apps/frontend/src/app/`.
- **API** paths start at `apps/backend/src/api/routes/`. **DB** paths start at `libraries/nestjs-libraries/src/database/prisma/`. Both snapshots were compared. Billing was being edited during the audit. Findings document the starting behavior and the tests needed for the combined release.
- This is a source and user-screenshot review. A route or registered control may depend on permissions, flags, provider approval or account data. No live workspace, sandbox purchase, deployment, real provider redirect, accessibility session or authenticated device walkthrough was exercised. The local Git ref does not prove what Railway serves. The supplied sidebar screenshot also differs from the local web snapshot.

## Highest priority

| Priority | Where a user gets stuck | Recommended behavior and acceptance test |
|---|---|---|
| P0 | **A paying teammate sees Free.** The newer web Settings paywall configures RevenueCat with `user.id`, caches the plan by user, and caches usage under one constant key. The older checkout also has a Stripe organization subscription table. Treating all web purchases as Stripe misses RevenueCat Web Billing. | Resolve access on the server for the authenticated workspace. Distinguish App Store, RevenueCat Web Billing and direct Stripe for subscription management. Scope plan and usage caches to the workspace. Test two members of A plus a Free workspace B. A stays Pro for both members. B stays Free after switching, relaunch, restore and delayed network responses. |
| P0 | **Posting allowance differs by client.** Web advertises five videos per month, scheduling included, unlimited channels. Its batch service uses UTC publish month. The older batch path reserves one free immediate batch and gates scheduled batches. A first-payer check also rejects another member. | Bring the monthly counter and transaction checks into the same branch as shared drafts and workspace access. Count one video once across destinations, never a saved draft. Confirm photo and text policy explicitly. Exercise videos 1, 5 and 6, simultaneous requests, failed retries and rescheduling across the month boundary. |
| P0 | **Saving a draft or editing a scheduled post can hit a missing route.** Native calls `GET/PUT /posts/drafts`, `DELETE /posts/drafts/:id` and `GET/PUT /posts/:id/scheduled`. Only the iOS checkout includes these handlers in the inspected API. | Merge the migration, routes and worker dependencies together. Create on web, edit on iPhone, refresh web, then edit concurrently. A stale save must show a conflict. Confirm cancel and reschedule survive refresh. |
| P0 | **A carousel can fail after media upload.** The newer web batch handler requires exactly one attachment per destination. The native payload supports multiple images and includes a source draft. | Exercise a single photo, two photos and ten photos through the actual deployed endpoint. Preserve order. Reject an incompatible destination before upload. Verify that consuming a draft happens once and only after acceptance. |
| P1 | **A web schedule appears on iOS with no edit action.** The web API writes `WEB`. Native enables editing for future, supported, nonrecurring `POST0` rows only. | Supply server capabilities for edit/cancel. Until supported, show why editing is unavailable and a safe way to open the post on web. Never offer editing merely because a post is in the future. |
| P1 | **Account deletion is missing from native Settings.** Web has an account deletion flow. The iOS actions found were sign out, help, legal links and replay. | Add a discoverable deletion entry with identity confirmation and clear consequences for shared workspaces and subscription renewal. Test both member and owner. |
| P1 | **Invalid Instagram images pass native preflight.** Web rejects feed images outside 4:5 through 1.91:1. Native checks the photo count and video duration without the same ratio check. | Check every slide. Flag the failing slide and let the user replace it before upload. Test both thresholds, a portrait 9:16 photo and a carousel with one invalid middle slide. |

Evidence for these release checks

- Web `billing/post0.paywall.tsx` (`post0Purchases`, `usePost0Plan`, `usePost0Usage`), `layout/settings.component.tsx`, `billing/post0.pricing.tsx`, `post0-site/post0-site.config.ts`. API `users.controller.ts` and `billing.controller.ts`. DB `schema.prisma` model `Subscription`, `post0/post0-access.service.ts`, `post0/post0-batch.service.ts`, `post0/post0-batch.repository.ts`, `posts/posts.service.ts`. Check the scheduled worker at dispatch as well as at creation.
- API `posts.controller.ts` and `post0-batches.controller.ts` in both snapshots. iOS `Publishing/SharedDraft.swift`, `Publishing/ScheduledPost.swift`, `Publishing/PublishingClient.swift` and `App/AppModel.swift`. The native checkout includes migration `20261212103000_shared_post_drafts`.
- Web `settings/delete-account.component.tsx`, `settings/global.settings.tsx`, `new-launch/providers/instagram/instagram.collaborators.tsx`. iOS `App/SettingsView.swift`, `Composer/ComposerState.swift` and `Video/VideoStore.swift`.

## Why existing users can see an empty workspace

The debug build selects `dev.post0.ai` in iOS `App/AppConfiguration.swift`. That establishes the environment only. An existing member signing in after guest onboarding can acquire **another workspace**. Both `claimGuestForUser` and the existing-user branch in `claimGuestInTransaction` in DB `auth-identities/auth-identity.repository.ts` assign that guest organization to the account. Channels remain attached to their original organization. The same email can therefore open two different channel inventories. This is a plausible explanation for the supplied screenshots, pending a comparison of active organization IDs.

Keep the guest workspace separate when it contains work. On sign-in, show both workspace names with channel counts and a clear selection if the intended destination is ambiguous. Verify a clean first-screen sign-in separately from a restored guest session. Do not infer payment ownership from membership.

## Screen and action inventory

P1 means a common task loses information, gives misleading feedback or blocks recovery. P2 means a useful follow-up. “Keep” is a proposed platform difference, not an existing product commitment.

| Surface | Web | iOS | Decision |
|---|---|---|---|
| Entry and welcome | Public site, login, account creation and query-driven onboarding modal | Welcome artwork, Get started, existing-account sign-in, three-step first post, replay | Keep platform-specific onboarding. Existing-account sign-in should land in the last valid workspace. |
| Authentication | Login, activation, forgot password, reset and login-required routes | Apple and Google controls plus email web flow. Expired session offers sign-in | P1 test email reset return and cancellation. Show the signed-in identity before any purchase. |
| Guest and sign-in handoff | Auth controller accepts a guest cookie during authentication | Get started can create a guest. First-screen Sign in has a separate path | P1 test a brand-new user versus an existing member with channels. Never silently import, publish or discard a guest draft into an existing workspace. Give a clear outcome if content stays behind. |
| Navigation | Desktop sidebar, account menu, responsive navigation and Settings panels | Posts home, calendar/list, composer navigation and Settings sheet | Keep. Use the same account and workspace names across surfaces. |
| Account identity and workspace | Account menu shows email. Organization selector loads memberships | Settings reads self and organizations. Name, email and workspace can occupy three lines. Switch validates member and organization together | P1 ship the approved two-line workspace/email header. Switch via a sheet with trailing checkmarks. On fetch failure distinguish unavailable data from an empty workspace. |
| Plans, trial and purchases | Monthly and yearly plans plus usage in the Post0 paywall. Separate billing and lifetime routes exist | Weekly, monthly and yearly packages when available, trial timeline and restore | P1 show usage and next reset month consistently. Keep store-specific packages. Suppress duplicate checkout while verification is unavailable. Show the actual purchase source. |
| Add channel | Channels page, provider picker and provider callback pages | First-run sheet, Settings and composer, then provider web flow | P1 maintain one provider availability list, explicit cancellation and retry. Preserve the initiating workspace through OAuth. |
| Channel management | Channel health, reconnect and pause. Sidebar groups and sorts integrations | Connect, reconnect and add another account grouped by provider. No corresponding pause control found | P1 paused or stale accounts should show the same reason and recovery action. A paused account must stay unavailable on both clients. |
| Channel order and selection | Sidebar sorting/grouping and a separate composer picker | Current composer uses toggle rows, drag handles and local UserDefaults keyed by session scope. Prototype shows wrapping avatars and short names | P2 persist per member and workspace if users expect sync. Show a gap line while dragging, keep the badge and image, announce the new position. Reordering must preserve selection. |
| Empty workspace | Web includes channel setup and a calendar empty state | First post and Settings both offer connection | P1 show workspace and identity before inviting a user to reconnect. Use separate loading, empty and failed states. |
| Calendar | Day, week, month and list controls, time zone, filters, drag support | Six-week month grid, thumbnails, overflow, Today and day agenda | Keep compact navigation. P1 test Bangkok midnight, changes to device time zone and adjacent-month posts. |
| History and status | Upcoming, Drafts and Published shortcuts, calendar filters and list | All, Scheduled, Drafts, Published, Failed and Processing filters. Recent window spans 30 days each way, month view loads a different range | P2 align Upcoming/Scheduled copy. Make the visible range and older-post navigation obvious. Retain failed/processing visibility. |
| Published detail | Calendar entries and platform actions | Direct links on cards/details for recognized URLs. Explicit fallback for missing links | P1 verify each provider's actual returned URL and delayed permalink. Never link to a different channel or a guessed URL. |
| New post start | Upload, recent files, media library, text-only and Agent entry | Photos picker, one video or up to ten photos. Native validation requires media and text | P1 preserve text-only web drafts and show a reason if iOS cannot publish them. P2 add a text route for supported providers. |
| Media picker and upload | MP4/JPG/PNG start screen says up to 1 GB. Dedicated Media page | Import policy caps video at 200 MiB. Individual JPEG files capped at 10 MiB. MP4 export and progress states | P1 display limits before picking and distinguish device import from server upload. Test MOV, oversized video, partial upload and retry without duplicate posts. |
| Carousel | Per-channel media checks, photo alt text and video cover options | Make cover, move left/right, remove and count. One ordered media set shared across destinations | P1 preserve alt text, crop, cover and unsupported settings when reopening drafts. Do not silently flatten a richer web post. |
| Caption and previews | Global and destination-specific content, previews and compatibility hints | Shared caption, length counter, first line supplies YouTube title | P1 explain which channel blocks posting and how to fix it. Keep richer per-channel variants read-only until round-tripping is safe. |
| Destination count | Newer batch API allows up to ten distinct integrations, including multiple accounts on one service | At most one account per platform. Seven providers cap one native post at seven | P1 make replacement explicit. A web draft with two Instagram accounts must retain both or open read-only. |
| Drafts | Web composer and calendar store draft posts | Local working copy, versioned shared drafts, sync retry, needs channel, conflict, web-only and on-device states | P1 prevent silent overwrites. Test offline creation, reconnection, deletion from another device and sign-out in the middle of a save. |
| Back and discard | Web editor modal and navigation guard | Save draft and native navigation. Scheduled editor has discard confirmation | P1 test untouched, edited, reverted and saved states independently. Returning to Calendar with no edits should close immediately. |
| Schedule and review | Posting slots, repeat controls, calendar moves and per-channel settings | Publish now, date picker, review, selected destinations and schedule confirmation | P1 use one quota explanation and one publish instant. Keep recurrence web-only for MVP. Protect projected occurrences from destructive edits. |
| Submission and recovery | Validation before submission, post states, plan prompt and calendar | Progress, per-channel result, retry selection and pending-publication recovery | P1 simulate timeout after server acceptance and mixed success. Retry only failed destinations. Check the same post and usage in both clients. |
| Bulk and saved sets | Bulk videos target saved channel sets and the next free posting slot | No native bulk flow found | Keep web-only. Show each resulting post in mobile history. |
| Analytics | Platform analytics and post statistics | Status and permalink only | Keep web-only for MVP. P2 consider a small post-level summary later. |
| Media library | Dedicated storage, browse and reuse | Device picker, draft restoration and cached receipts | P2 add shared recent uploads before building a full media manager. |
| AI, integrations and tools | Agent routes, AI helpers, OAuth approval, approved apps, public API, automations, webhooks and third-party features, subject to role and flags | No native management screens found | Keep on web. Drafts created externally must remain identifiable and safe to open. |
| Profile, teams and preferences | Global Settings, language, teams, signatures, sets and role-dependent tabs | Settings groups account, plan, channels, support, walkthrough, privacy, terms, version and sign out | Keep advanced configuration on web. P1 keep in-app ownership, deletion, workspace membership and support paths unambiguous. |
| Service and error states | Error, activation, auth callback, plan unavailable and retry states | Session expiry, provider cancellation, history retry, partial results and schedule conflict | P1 distinguish permission, network, account, provider and quota failures. Preserve entered content. |

### Evidence map

- iOS `App/PostizRootView.swift`, `App/SettingsView.swift`, `Authentication/NativeAuthentication.swift`, `Session/PostizSession.swift`, `ProviderWeb/ProviderWebFlow.swift`, `App/Post0PaywallView.swift`, `App/Post0SubscriptionStore.swift`.
- iOS `App/PostsWorkspaceView.swift`, `App/PostsCalendar.swift`, `Domain/Models.swift`, `Composer/ComposerView.swift`, `Composer/ComposerViewModel.swift`, `Composer/ComposerState.swift`, `App/LocalDraftStore.swift`, `App/PendingPublicationStore.swift`, `App/RetrySelection.swift`, `Publishing/ScheduledPostSheet.swift`.
- Web `design/app.shell.tsx`, `layout/organization.selector.tsx`, `layout/top.menu.tsx`, `layout/settings.component.tsx`, `onboarding/onboarding.tsx`, `channels/channels.component.tsx`, `launches/launches.component.tsx`, `launches/calendar.nav.tsx`, `launches/filters.tsx`, `launches/calendar.tsx`, `launches/bulk.videos.tsx`, `launches/repeat.component.tsx`.
- Web `new-launch/post.start.tsx`, `new-launch/composer.steps.tsx`, `new-launch/manage.modal.tsx`, `new-launch/picks.socials.component.tsx`, `platform-analytics/platform.analytics.tsx`, `new-layout/layout.media.component.tsx`, `layout/layout.context.tsx`.

## Platform-by-platform posting controls

Source comparison uses web `new-launch/providers/<provider>/` form registrations and iOS `Publishing/PublishingClient.swift` (`post` and `batch`), `Publishing/SharedDraft.swift`, `Domain/Models.swift`. Web provider controls can depend on content type and permissions.

| Channel | Web options beyond the native form | Native behavior and risk |
|---|---|---|
| Instagram | Feed format, collaborators, trial reel options and aspect ratio checks | Sends a regular post. Guard unsupported story or trial settings and invalid photos. |
| TikTok | Direct publish or upload for later, title and music options | Direct publish, privacy, interactions, disclosure and AI flag. Auto music is off. **Never turn an inbox draft into a public post** when reopening it. |
| YouTube | Separate title, tags, audience, visibility and preview | Video only. First caption line becomes title. Visibility and kids audience supported. Preserve custom titles and tags. |
| Facebook Pages | Post type including story, video title, link and text formatting | Sends a regular post. Label Pages consistently and preserve the page identity. |
| Threads | Web text entry, destination-specific content and preview | Native uses default settings and requires media. Show a clear explanation for a text-only draft. |
| LinkedIn | Image carousel and carousel name | Native sets the document-style image carousel option to false. Distinguish document carousel from a set of photos. |
| X | Reply audience, articles, community and disclosure fields | Native sends replies open to everyone and caps photos at four. Never broaden an existing restricted reply audience. |
| Pinterest | Board, link and title controls. Included in newer API allowlist | Absent from native Provider enum. Keep gated during review. Do not hide the rest of a mixed-provider post. Use display name with handle fallback. |

The native reader already protects several of these cases. In `Publishing/SharedDraft.swift`, `form()` rejects duplicate providers, unsupported providers, an incompatible YouTube title, a non-default X reply audience, a TikTok upload-only draft and other unsupported settings. The draft is then presented as web-only. Maintain this safeguard when adding editing support.

## Visual consistency checks

- Native `App/Post0Design.swift` defines ink CTA controls, a warm canvas, white cards, a 44-point touch target, and connected/success green #00BC7D. Keep connection status distinct from a selected destination. A selected destination uses a dark outline and full opacity. A connected account can still be unselected.
- In the prototype, inactive photos dim to 48%. Keep names readable, retain the platform badge when dragging, and distinguish unselected accounts from accounts that cannot publish. In the compact picker, announce the full name, provider, state and position. Keep the existing failure reason from the native row.
- Verify narrow layouts with a long name and email. Compare the real first-run sheet, composer, Settings and web provider pages. Preserve YouTube's natural aspect ratio, rounded square platform badges and circular profile images. Inspect asset quality at device scale before replacing files.

## Web route coverage

The newer web snapshot has the following page groups. Public content and operational tools need no native equivalents unless explicitly selected for the creator workflow.

- Creator surfaces — `/launches`, `/channels`, `/media`, `/analytics`, `/settings`, `/billing`, `/billing/lifetime`, `/agents`, `/agents/[id]`, `/plugs`, `/third-party`.
- Access — `/auth`, `/auth/login`, `/auth/login-required`, `/auth/activate`, `/auth/activate/[code]`, `/auth/forgot`, `/auth/forgot/[token]`. Test browser return, expiry, dismissal and tenant selection.
- Provider and handoff — `/provider/add`, `/provider/[p]`, `/integrations/social/[provider]`, `/oauth/authorize`, `/p/[id]`, `/modal/[style]/[platform]`. Test small screens, no eligible account, selected row contrast and retry.
- Public and legal — `/`, `/pricing`, `/faq`, `/privacy`, `/terms`, `/mcp`, blog, comparison, cross-post and guide pages, plus safe-zone, caption, posting-time and video-spec tools. Keep plan, platform count and limit claims aligned with the clients.
- Operations — `/err`, `/admin/errors`, `/admin/stats`. Keep operational data and administration on web.

## Device verification still required

1. Run one combined build against the same development API. Record the web revision, iOS build and API revision first. Check the workspace ID and redacted email on both devices.
2. Use two workspaces, a second member, two Instagram profiles with matching photos and one disconnected channel. Compare the account list, health, selection, order and switching. Repeat while offline.
3. Save one draft per provider in each direction. Include a restricted X reply setting, a TikTok inbox draft, a web-only text post, and two Instagram destinations. Compare the full payload before and after a round trip.
4. Use test destinations only. Test UTC month rollover in Bangkok, moving a schedule, cancel, a partial failure, retry and restored connectivity. Confirm one record per destination and one video quota charge per batch.
5. Use a sandbox purchaser and a different member to test purchase, cancel before renewal, expiry, refund, restore, workspace change and sign-out. Confirm the owner sees the correct management path and the teammate sees the shared benefit.
6. Capture matched screenshots for small and large screens, enlarged text, keyboard open, light/dark appearance, long workspace names, duplicate avatars, five and six destinations, drag across a row break, empty states and recovery controls. Check VoiceOver and keyboard reorder separately.
