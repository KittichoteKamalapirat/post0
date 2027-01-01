# YouTube API Services audit and quota extension (submitted 2026-11-09)

This is a reference copy of what we submitted on the YouTube Data API Services
Audit and Quota Extension form (https://support.google.com/youtube/contact/yt_api_form).
If Google replies with questions, start here. For a re-audit, update this file
with what changed.

Personal contact details (legal name, address, email) are left out on purpose.

## Why we applied

The default YouTube Data API quota is 10,000 points per day per Google Cloud
project. `videos.insert` costs 100 points, so all Post0 users share about
100 uploads per day. That runs out with a handful of active creators.

## Section 1: Request type

- Complete a compliance audit to request additional quota

## Section 2: Organization and contact

- Applying as: an individual user
- Organization legal name: self
- Parent company: self
- Primary website: https://post0.ai
- Category: Creator Tools and Services
- Organization size / type: Independent Developer/Sole Proprietor
  (the footer says Post0 is operated by an individual in Thailand, with no registered company)
- Technical and business contact: same as the primary contact

## Section 3: Business model

### Describe your organization's work as it relates to YouTube

> Post0 (https://post0.ai) is a cross-posting and scheduling tool for solo video creators. A creator makes one short video and uses Post0 to publish it to their own accounts on YouTube, TikTok and Instagram (plus optional channels such as Facebook Pages, Threads, LinkedIn and X) from one place, either right away or at a scheduled time. Post0 is available on the web, with an iPhone app coming soon.
>
> How we use YouTube:
> - A creator connects their own YouTube channel through Google OAuth. We only act on channels the signed-in user owns or manages, and only when they ask us to.
> - Account identity (userinfo.profile): we read the Google account ID, name and profile picture to identify the connected account. If a user chooses Sign in with Google, we also request userinfo.email to create their Post0 account; sign-in requests no YouTube scopes.
> - Uploads (youtube.upload): when the creator schedules or publishes a post, Post0 uploads their video to their channel with the title, description, tags, privacy status (public, unlisted or private), the "made for kids" declaration and an optional custom thumbnail, exactly as the creator set them. We never upload, edit or delete anything the creator did not explicitly choose.
> - Channel info (youtube.readonly): we read the channel name, avatar and basic video details so the creator can pick and confirm the channel they connected.
> - Analytics (yt-analytics.readonly): we show the creator read-only YouTube Analytics for their own channel, such as views, watch time, average view duration, subscribers gained and likes, so they can compare performance across platforms in one dashboard.
>
> Value to users: solo creators lose hours every week re-uploading the same video to each platform and re-typing captions. Post0 turns that into one upload and one schedule, keeps each platform's settings correct (for example YouTube Shorts titles, privacy and made-for-kids flags), and reports results in one place. This lets creators post consistently on YouTube without extra manual work.
>
> Users can disconnect YouTube at any time in Post0, revoke access from their Google Account settings, and request deletion of all stored data by emailing hello@post0.ai (completed within 30 days). Our use of Google API data complies with the Google API Services User Data Policy, including the Limited Use requirements. We do not sell YouTube data or use it for advertising or model training.

This is the revised text we recommended before submitting. If the submitted
version differed, correct it here.

### Other answers

- Target audience: Individual Content Creators (YouTubers, influencers) only
- Monetization: Recurring Subscriptions, Freemium
- Google / YouTube partner manager: No
- How we learned about the API: Google Developer Documentation
- Content Owner IDs, Google Ads Customer IDs: none

## Section 4: API client

- API Client name: Post0 (name does not contain "YouTube")
- Primary access URL: https://post0.ai
- Privacy Policy URL: https://post0.ai/privacy
- Terms of Service URL: https://post0.ai/terms
- Publicly accessible: Yes

## Section 5: Use cases and quota

- Number of projects: 1
- Google Cloud project number: 505093554934
  (checked: the live Google OAuth client on post0.ai starts with this number.
  Sign in with Google and the YouTube integration share `YOUTUBE_CLIENT_ID`)
- Use case categories: Video Uploading & Account Management; Analytics & Reporting
- Requires Google sign-in (OAuth 2.0): Yes
- Derived metrics / 36-month stats storage addendum: not requested
- Expected API usage volume: 1,000 to 10,000 requests per day

### Endpoints selected

These are the only YouTube Data API calls in
`libraries/nestjs-libraries/src/integrations/social/youtube.provider.ts`:

| Endpoint | Used for | Cost |
| --- | --- | --- |
| youtube.videos.insert | resumable upload of the creator's video | 100 |
| youtube.thumbnails.set | optional custom thumbnail | 50 |
| youtube.channels.list | channel name and avatar when connecting | 1 |
| youtube.videos.list | video details and stats | 1 |

Analytics charts use the YouTube Analytics API (`reports.query`), which is not
on this list. If we add a new YouTube endpoint, such as comments or playlists,
Google has to be told before it ships (Developer Policies attestation).

#### Comments (built January 2027, switched off)

Reading and answering comments is in the code, but closed until
`POST0_COMMENTS_PLATFORMS` names `youtube`. It adds the scope `youtube.force-ssl`
and these endpoints. Comments are read when the creator opens the Comments page
and are never stored.

| Endpoint | Used for | Cost |
| --- | --- | --- |
| youtube.commentThreads.list | newest comments on the creator's videos | 1 |
| youtube.comments.list | the answers, when a thread has more than came with it | 1 |
| youtube.comments.insert | a reply the creator wrote and sent | 50 |
| youtube.videos.list | titles of the videos that were commented on | 1 |

Opening the page costs 2 units for each channel, plus 1 for each of the newest 50
threads with more answers than came with it, so 52 at most.

Do not switch it on with project 505093554934 (dev and live share it) before
Google verified the new scope: every user who connects YouTube would see the
"unverified app" screen, and the project gets a limit of 100 new users. Test with
a separate Google Cloud project. Update the privacy page in the same release.

### Quota requested

**Total per day (all endpoints except search.list and videos.insert): 50,000**

> Post0 uses this quota only for youtube.thumbnails.set, youtube.channels.list and youtube.videos.list, on channels whose owners connected them through OAuth. Estimate at our 12-month target of about 1,000 connected creators: (1) thumbnails.set at 50 points each, for about 500 uploads per day with roughly one third using a custom thumbnail, is about 8,300 points. (2) channels.list when a creator connects or refreshes a channel, at 1 point each, is about 2,000 points. (3) videos.list to show creators the status and statistics of videos they published through Post0, refreshed a few times a day, is about 10,000 to 15,000 points. That totals roughly 25,000 points per day. We request 50,000 to cover growth and retry headroom. We do not call search.list and do not poll channels in bulk.

**youtube.videos.insert: 100,000 (= 1,000 uploads per day)**

> 100,000 quota points equals 1,000 video uploads per day at 100 points per upload. Each upload is a single video that a creator explicitly scheduled or published to their own connected channel. Post0 never uploads automatically or on a user's behalf without their action. The current default of about 100 uploads per day is shared across all Post0 users, so a few active creators posting daily already use most of it. Our target is about 100 paying creators within 3 months and 1,000 within 12 months, each posting 1 to 3 Shorts per day, which is about 300 to 1,000 uploads per day. Uploads use the resumable upload endpoint, and failed uploads are retried with backoff rather than re-sent in a loop.

## Evidence uploaded

These copies are kept in the project files under `youtube-audit/`.

| Field | File | Notes |
| --- | --- | --- |
| Privacy Policy screenshots | privacy.png | post0.ai/privacy sections 5 and 10, with the address bar showing |
| Homepage screenshot | privacy-link-and-youtube-logo.png | YouTube card on the homepage, plus the footer Privacy link |
| Terms of Service | post0-terms-of-service.pdf | PDF of post0.ai/terms. Section 3 binds users to the YouTube ToS and links the Google Privacy Policy |
| Conditional evidence (OAuth + upload flow) | post0-youtube-demo.mp4 | 1080p, 2:19, 5.9 MB. Captions per scope: Google sign-in, YouTube consent, channel pick, analytics, upload, result in YouTube Studio (Unlisted), disconnect |
| Architecture diagram | post0-architecture-diagram.png | |
| User flow diagram | post0-user-flow-diagram.png | 14 steps in 4 lanes |

The policy pages these refer to were changed for the audit:

- PR #10: privacy section 5 links the YouTube ToS, the Google Privacy Policy and Google's revoke page. Terms section 3 binds YouTube users to the YouTube ToS.
- PR #11: privacy section 5 lists the Sign in with Google scopes (`userinfo.profile`, `userinfo.email`).

Keep these pages consistent with the answers above. A reviewer compares them.

## Known weak spots if Google follows up

- The demo's consent screen says "post0.ai already has some access" instead of
  listing each scope. To show the full list, remove Post0 at
  https://myaccount.google.com/permissions and record that step again.
- The iPhone app is described as "coming soon". Update the description once it is on the App Store.

## Status

- 2026-11-09: submitted. Waiting for Google's email reply (usually a few weeks).
- 2026-11-25: Google asked for demo credentials (test account with a connected channel). Sent.
- 2026-11-26: ToS Violations Report V.1, reply due within 7 business days (about 2026-12-08):
  1. III.D.1c, multiple project numbers: only 505093554934 is used (prod and dev share the OAuth client).
  2. III.E.4a-g, refresh and delete API data: fixed in PR #62. Disconnect erases tokens, name and avatar.
     A weekly `channelInformationWorkflow` refreshes YouTube channel name and avatar and erases older
     disconnected rows. Analytics are only cached for 1 hour in Redis.
  3. and 4. III.F.2a, branding: fixed in PR #61. The official icon, unaltered, at least 20px tall,
     everywhere including the homepage.
  The reply draft is in project files at `youtube-audit/reply-tos-violations-v1.md`. Send it only after
  both PRs are live on post0.ai.
