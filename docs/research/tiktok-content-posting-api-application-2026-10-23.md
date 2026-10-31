# TikTok Content Posting API application — 2026-10-23

## Submission record

- Product / organization name: Post0
- Website: https://post0.ai
- Application: TikTok Content Posting API production-access application
- Submission date: 2026-10-23
- Submission status: Submitted (reported by the project owner)
- TikTok App ID: `7628460953600051207`
- Uploaded demonstration: `Post0 TikTok Content Posting API Demo - Points 1-5.mp4`

This document records the exact answers used in the submitted application so a future review or resubmission can remain consistent. It intentionally contains no TikTok client secret, access token, refresh token, authorization code, or test-account credential.

## General information

### Full Name

Kittichote Kamalapirat

### Organization name

Post0

### Organization website

https://post0.ai

### Describe your organization's work as it relates to TikTok

> Post0 is a social media publishing platform that helps creators and small businesses prepare, schedule, and publish their own video content to accounts they connect. For TikTok, users explicitly connect their own account, choose TikTok-specific privacy, interaction, and commercial-content settings, review the post, and submit it through TikTok’s Content Posting API. Post0 displays submission and publishing status and does not post without the user’s explicit action.

### TikTok representative email address

Not provided.

## API client information

### App ID requesting access to the Content Posting API

`7628460953600051207`

This ID was taken from the Post0 application URL in the TikTok Developer Portal: `https://developers.tiktok.com/app/7628460953600051207/live`.

### Explain the goal of your application and how Content Posting API integration can be beneficial

> Post0 helps creators and small businesses publish their own short-form videos across social platforms from one workflow. Integrating TikTok's Content Posting API lets users connect their own TikTok account, upload a video, review current account permissions and video-duration limits, choose TikTok-specific privacy, interaction, and commercial-content settings, explicitly consent to publishing, and view submission and publishing status. This reduces repetitive manual uploading while keeping every TikTok post and setting under the user's control.

### Approximate daily users publishing videos to TikTok

Less than 100.

### Explain how you determined the daily usage estimate

> Post0 is in early production, and current usage of the TikTok publishing feature remains below 100 unique publishing users per day. This estimate is based on the current size of our user base and observed usage of the TikTok publishing workflow, with additional headroom for near-term growth.

## Supporting documents

### Screen recording

Uploaded file: `Post0 TikTok Content Posting API Demo - Points 1-5.mp4`

The recording was prepared to demonstrate the complete Post0-to-TikTok publishing flow and the five required UX areas documented in [TikTok's Content Sharing Guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines). The implementation and demo checklist is recorded separately in [TikTok Direct Post audit UX checklist](./tiktok-direct-post-audit-ux-checklist-2026-10-22.md).

### API response data fields saved in Post0's database

> Post0 saves only the following TikTok API response fields needed to maintain a connected account and its publishing records:
>
> OAuth: access_token and refresh_token. Post0 also stores a locally calculated token-expiration timestamp.
>
> User information: open_id, display_name, username, and avatar_url.
>
> Content Posting API: publish_id and publicaly_available_post_id (when returned). The resulting TikTok post URL and Post0's corresponding internal publication state are stored with the post record.
>
> Creator-info fields such as privacy_level_options, comment_disabled, duet_disabled, stitch_disabled, and max_video_post_duration_sec are fetched immediately before publishing for validation and are not saved in the database.

The spelling `publicaly_available_post_id` is retained because it is the field name returned by TikTok's publish-status response and consumed by the integration.

## Declarations accepted

All three required declarations were checked before submission:

1. I have read and agree to the TikTok for Developers Terms of Service and my current and proposed access to, and use of, Content Posting API comply with the Production-use Guidelines.
2. If I provide a demo account and instructions on how TikTok can access my API client, I understand and agree that TikTok is not bound to any terms of service or policies that apply to such account or access to my API Client.
3. The above facts are true to the best of my knowledge and I understand that should the above facts be found to be untrue, TikTok may terminate my API client's access to some or all TikTok for Developers API Services.

## Resubmission guidance

- Reuse these answers unless the product behavior, stored TikTok fields, daily publishing-user range, organization identity, or TikTok App ID changes.
- Before resubmitting, verify the answers against the current production implementation and update the dated record rather than silently changing this historical submission.
- Never add credentials, OAuth authorization codes, access tokens, refresh tokens, or private test-account details to this repository.
