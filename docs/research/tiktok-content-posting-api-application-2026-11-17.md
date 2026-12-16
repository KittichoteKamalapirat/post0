# TikTok Content Posting API application: resubmission, 2026-11-17

## Submission record

- Product / organization name: Post0
- Website: https://post0.ai
- Application: TikTok Content Posting API production-access application (resubmission)
- Submission date: 2026-11-17
- Submission status: Submitted (confirmed by the project owner; TikTok's page said to expect an answer in 2 to 4 weeks)
- TikTok App ID: `7628460953600051207`
- Uploaded demonstration: `submission 4 final with analytics.mp4`
- This is the fourth submission. The first three were rejected; see "Rejection history" below.

This record follows the [2026-10-23 submission](./tiktok-content-posting-api-application-2026-10-23.md). The answers are the October answers, reused for consistency, with one paragraph added to the stored-fields answer. It contains no TikTok client secret, access token, refresh token, authorization code, or test-account credential.

## Answers

### Unchanged from 2026-10-23

- Full Name, Organization name, Organization website
- Describe your organization's work as it relates to TikTok
- TikTok representative email address (not provided)
- App ID
- Explain the goal of your application and how Content Posting API integration can be beneficial
- Approximate daily users publishing videos to TikTok: Less than 100
- Explain how you determined the daily usage estimate

### API response data fields saved in Post0's database

The October answer, plus a final paragraph about Analytics, because the demonstration now shows the Analytics page.

> Post0 saves only the following TikTok API response fields needed to maintain a connected account and its publishing records:
>
> OAuth: access_token and refresh_token. Post0 also stores a locally calculated token-expiration timestamp.
>
> User information: open_id, display_name, username, and avatar_url.
>
> Content Posting API: publish_id and publicaly_available_post_id (when returned). The resulting TikTok post URL and Post0's corresponding internal publication state are stored with the post record.
>
> Creator-info fields such as privacy_level_options, comment_disabled, duet_disabled, stitch_disabled, and max_video_post_duration_sec are fetched immediately before publishing for validation and are not saved in the database.
>
> Profile statistics (follower_count, following_count, likes_count, video_count) and per-video statistics (like_count, comment_count, share_count, view_count) are requested only when the user opens the Analytics page and are displayed, not saved in the database.

Checked against `libraries/nestjs-libraries/src/integrations/social/tiktok.provider.ts` on 2026-11-17: the fields the provider returns for saving are the same as in October. Not traced: whether Analytics numbers are held briefly in the application cache.

## What changed in the product since 2026-10-23

- The TikTok post settings were brought in line with TikTok's required UX, Points 1 to 5 of the [Content Sharing Guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines): no default privacy, interactions off by default, commercial disclosure with the Promotional content and Paid partnership labels, the consent text, and the processing notice.
- Postiz branding was removed from the screens shown in the demonstration.
- iPhone `.mov` uploads are accepted.
- A setting, `TIKTOK_VIDEO_SOURCE`, can switch video transfer from `FILE_UPLOAD` to `PULL_FROM_URL`. Production uses `FILE_UPLOAD`, the same as in October's upstream code.

None of these change which TikTok fields are stored.

## Demonstration video

Uploaded: `submission 4 final with analytics.mp4` (4 min 14 s, captioned, from the owner's local assets folder). A second recording exists and was not used.

- `submission 4 final with analytics.mp4` (uploaded). Shows the consent text changing to include the Branded Content Policy when Branded content is selected, and Branded content selected on its own. Analytics is a separate clip joined at the end.
- `submission 5 final.mp4` (not uploaded). One continuous take that shows the TikTok consent screen clearly and goes straight into Analytics. It does not show the Branded Content Policy consent text.

## Known issue at the time of resubmission

On 2026-11-17, videos posted as "Only me" would not play on TikTok ("Couldn't play video" in the app, endless loading on tiktok.com). This also happened to an "Only me" video posted from the TikTok app itself, with Post0 not involved, so it is not caused by the integration. Because an unaudited app can only post as "Only me", every test post from Post0 was affected, and the demonstration does not show the posted video playing.

## Rejection history

The reasons below are from the rejection messages the owner shared on 2026-11-17. Text in quotation marks is TikTok's wording; the rest is a summary, because the full messages were not saved in this repository.

| Rejected | Demonstration submitted | Reason given by TikTok |
|---|---|---|
| 2026-10-22 | First recording | The video did not demonstrate Points 1 to 5 of the UX Guidelines end to end. |
| 2026-11-03 | `Post0 TikTok Content Posting API Demo - Points 1-5.mp4` (submitted 2026-10-23) | The video did not show a successful publication result on TikTok. |
| 2026-11-16 | `tiktok-posting-3-review.mp4` | Three points. (a) It must demonstrate all items of "Required UX Implementation in Your App". (b) The video "does not clearly show the complete website interface or full Website URL". (c) The "integration is implemented through a third-party platform or service instead of the applicant's own app"; the app must not "use or display any third-party or unrelated platforms, services or brand names". |

## What was changed for this submission

Answering the 2026-11-16 rejection, point by point.

(a) Required UX. The TikTok post settings had real gaps, fixed in PR 48 on `main` and PR 49 on `develop`:

- Commercial disclosure is a toggle that is off by default. Turning it off clears both options.
- The label notice appears only after a choice: Your brand gives "Promotional content"; Branded content, alone or with Your brand, gives "Paid partnership".
- With disclosure on and nothing chosen, publishing is blocked with "You need to indicate if your content promotes yourself, a third party, or both."
- Privacy has no default. Options read Everyone, Friends, Followers, Only me, limited to what TikTok returns for the account. A missing choice shows "Choose who can see this TikTok post."
- "Only me" is disabled while Branded content is selected, with "Branded content visibility cannot be set to private."
- Comment, Duet and Stitch start unchecked. Ones the creator turned off in TikTok are greyed out and can no longer be ticked (the shared checkbox ignored `disabled` before).
- The consent line uses TikTok's sentence and adds the Branded Content Policy link when Branded content is selected.

(b) Full interface and URL. The recording shows the whole browser window with the address bar (`post0.ai`, `tiktok.com`) for the entire flow, at 1920 by 1240.

(c) Third-party branding. Postiz names, links and assets were removed from every screen a reviewer can reach: the onboarding tutorial video step, the billing-page tutorial link (PR 50), the affiliate menu link, the Chrome extension prompt, `docs.postiz.com` links, the Settings cards for Postiz-published tools, UI text in all locale files, and backend display strings. The sidebar now shows the Post0 logo and wordmark, with a white logo on dark backgrounds.

Answering the earlier rejections, in the recording itself:

- Points 1 to 5 are each named in an on-screen caption at the moment they are shown.
- The recording continues to the TikTok profile, where the published post appears as Private with the "Promotional content" label, and then shows the Analytics page reading the account's numbers.

## If it is rejected again

Things a reviewer could still object to, known at the time of submission:

- The posted video does not play on TikTok (see "Known issue" above), and the recording stops before that is visible. If the reason mentions the publication result, re-record once private videos play again.
- The post preview pane is headed "Global Edit" instead of the account name. The account name is shown in the settings panel (Point 1). Not changed.
- The test account is private and the app is unaudited, so "Everyone" does not appear in the privacy list (TikTok returns "Followers" for a private account) and Duet and Stitch are disabled by TikTok. A reviewer expecting to see them could read that as missing. A public test account would show them, but an unaudited app cannot post to one.
- The usage explanation says the estimate is based on "observed usage of the TikTok publishing workflow". At submission, that usage was almost entirely the owner's own test posts.
- Analytics is a separate clip joined to the end of the recording.

Useful when re-recording: the checklist in [TikTok Direct Post audit UX checklist](./tiktok-direct-post-audit-ux-checklist-2026-10-22.md), and QA steps 3 to 13 in PR 48's description, which walk through every required state in order.
