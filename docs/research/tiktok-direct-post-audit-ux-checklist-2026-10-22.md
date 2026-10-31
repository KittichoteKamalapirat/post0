# TikTok Direct Post audit UX checklist (2026-10-22)

## Bottom line

TikTok rejected the submitted demo because it did not visibly demonstrate the full "Required UX Implementation in Your App" flow. The current official guideline is dated August 4, 2026. A replacement demo should show the production web app from media selection through an in-app terminal publish state, plus every applicable control and validation below. Authorization alone and then opening the finished post on TikTok are not enough.

Primary source: [TikTok Content Sharing Guidelines — Required UX Implementation in Your App](https://developers.tiktok.com/docs/en/content-sharing-guidelines#required-ux-implementation-in-your-app).

## Points 1–5: implementation and demo evidence

### 1. Retrieve current creator information when the Post to TikTok page renders

- Call `/v2/post/publish/creator_info/query/` when the publishing page renders; do not rely on creator data cached when the account was connected.
- Display the returned creator nickname so the destination TikTok account is unambiguous.
- Render only the returned `privacy_level_options`.
- Respect `comment_disabled`, `duet_disabled`, and `stitch_disabled` in the interaction controls.
- If creator info reports that posting is unavailable—for example, the post cap, posting ban, or active-user cap was reached—stop the attempt and tell the user to try later.
- For video, compare the selected file's duration with `max_video_post_duration_sec` and stop an over-limit post before upload.

TikTok's [Query Creator Info reference](https://developers.tiktok.com/docs/en/content-posting-api-reference-query-creator-info) lists the authoritative response fields, account-specific privacy values, interaction flags, duration limit, and posting-cap errors.

**Demo evidence:** open the TikTok posting page; show the nickname and the privacy/interaction controls populated for that account. Also demonstrate the duration rejection and unavailable-to-post handling if those states apply to the integration or can be reached legitimately. Do not fake a production response merely for the recording.

### 2. Require the user to enter/select post metadata

- Provide an editable title/caption field. Preset copy, hashtags, and mentions must remain editable before posting.
- Provide a privacy dropdown containing only the latest creator-info options.
- The privacy dropdown must initially have no selection; the user must manually choose a value. Do not preselect `SELF_ONLY`, `PUBLIC_TO_EVERYONE`, or any other option.
- For video, show `Allow Comment`, `Duet`, and `Stitch` controls. Each must start unchecked and require the user to opt in.
- When creator info disables an interaction, its checkbox must be disabled and visually greyed out.
- For a photo post, show only `Allow Comment`; Duet and Stitch do not apply.
- Before the publish control, show the required music declaration: **“By posting, you agree to TikTok's Music Usage Confirmation”**, with the policy name linked to TikTok.

**Demo evidence:** begin with no privacy selected and no interactions selected; open the privacy dropdown, manually choose an allowed option, then intentionally opt in to any enabled interaction. Show disabled controls greyed out when returned by TikTok. Keep the declaration and final publish action visible together.

### 3. Implement commercial-content disclosure and its validation

- Provide a content-disclosure toggle asking whether the post promotes the creator, a brand, product, or service. It must start off.
- Turning it on must reveal two independently selectable choices: `Your Brand` and `Branded Content`.
- `Your Brand` means the creator or their own business and must explain that TikTok will apply the **“Promotional content”** label.
- `Branded Content` means another brand or third party and must explain that TikTok will apply the **“Paid partnership”** label. Selecting both produces the paid-partnership result.
- The choices are multi-select, but at least one is required after disclosure is on. With neither selected, disable publishing and explain that the user must identify self-promotion, third-party promotion, or both.
- Branded content cannot use private/Only Me visibility. Either disable Branded Content while privacy is Only Me and explain why, or automatically move visibility to an eligible public/friends setting and explain the change.
- If Branded Content is already selected before privacy is chosen, disable Only Me and explain: **“Branded content visibility cannot be set to private.”**

**Demo evidence:** show the toggle off by default, turn it on, show both choices, show the no-choice validation, select each branch, and show the visibility conflict behavior. If the unaudited client can only post `SELF_ONLY`, demonstrate that Branded Content is disabled with the reason; do not submit an invalid combination.

### 4. Change the declaration for commercial content

- No disclosure, or only `Your Brand`: show the music-usage declaration from Point 2.
- Only `Branded Content`, or both choices: the declaration must link to and obtain agreement with both TikTok's Branded Content Policy and Music Usage Confirmation.

**Demo evidence:** make the declaration visibly change as the user switches between Your Brand and Branded Content. The declaration must appear before the publish action.

### 5. Give users full awareness and control through completion

- Display an actual preview of the media that will be posted.
- Do not add a promotional watermark, logo, link, or promotional text to the content itself.
- Keep all preset title text and hashtags editable.
- Do not begin sending media to TikTok until the user expressly consents. A TikTok-specific final action such as `Post to TikTok` makes this clearer than a scheduling-only label.
- Immediately after consent, tell the user that processing may take a few minutes before the post appears on their profile.
- Poll `/v2/post/publish/status/fetch/` or consume TikTok status webhooks and surface the post state in the app, including success and actionable failure. TikTok documents both mechanisms in [Get Post Status](https://developers.tiktok.com/docs/en/content-posting-api-reference-get-video-status).

**Demo evidence:** show the preview, edit the title, make the final consent action, show the processing message/state in Post0, and remain in Post0 until it shows publish success (or a terminal failure). Opening TikTok afterward may corroborate success, but it does not replace in-app status handling.

## Gap analysis: `tiktok 2.mp4`

Reviewed file: `/Users/kittichotekamalapirat/Documents/assets/post0/tiktok 2.mp4` (59.67 seconds, H.264/AAC, 1896×1080).

| Requirement | Visible in recording | Assessment |
| --- | --- | --- |
| TikTok authorization | Permission page is shown | Useful context, but not a substitute for Points 1–5. |
| Destination account | `Not Sanji (@not.sanji0)` is shown | Meets the visible nickname/account requirement. |
| Latest privacy options | A dropdown is present | The recording jumps to `Self only`; it does not prove an initially blank state, manual selection, or that only API-returned options are offered. |
| Title/caption | `Test Oct 4` appears in the composer/preview | Editability is not demonstrated. |
| Preview | Full video preview is visible | Meets the preview requirement. |
| Comments/Duet/Stitch | Three unchecked boxes are visible | Manual opt-in is not demonstrated. On the private test account, Duet and Stitch should be visibly disabled/greyed when creator info reports them disabled; that is not clear. |
| Music declaration | Not visible | Missing. |
| Commercial disclosure | `Disclose Video Content` is visible and off | The on-state, both choices, required-choice validation, labels, privacy conflict, and declaration changes are all missing. |
| Explicit upload consent | `Add to Calendar` is clicked | Ambiguous as TikTok upload consent, and the required declaration is absent beside it. |
| Processing notice | Not visible | Missing. |
| In-app publish status | Not visible | The recording leaves Post0 and checks TikTok manually; it does not demonstrate polling/webhook-backed processing and completion in Post0. |
| Duration/cannot-post guards | Not visible | No over-duration or creator-unavailable block is demonstrated. |
| Sensitive information | A six-digit TikTok verification code is visible around 00:47 | Redact this section or re-record without exposing a live authentication code. |

## Recommended replacement demo sequence

1. Start in Post0 with an already connected test account, or briefly show authorization without exposing credentials or verification codes.
2. Open a new TikTok post and pause so the destination nickname, blank privacy selector, unchecked interactions, disclosure toggle off, and media preview are legible.
3. Edit the caption/title and select privacy manually from the visible account-specific options.
4. Show interaction opt-in and a legitimately disabled/greyed interaction, if returned by creator info.
5. Turn disclosure on; demonstrate the missing-choice block, Your Brand label, Branded Content label, privacy incompatibility, and declaration change. Return to a valid combination for the actual test post.
6. Show the mandatory declaration directly above or beside the final TikTok-specific consent action.
7. Click the final action once, then show Post0's processing notice and live status through `PUBLISH_COMPLETE`.
8. Optionally open TikTok and show the finished private post after Post0 reports success.
9. Add short, clearly separated demonstrations of the duration and creator-unavailable guards when they can be produced legitimately. If one conditional state cannot be triggered, explain it in the audit notes and include implementation evidence rather than simulating TikTok data in production.

## Audit caution

The guideline also says the product must serve authentic creators and a broad audience, rather than merely copying arbitrary content from another platform or acting as a private/internal uploader. The replacement video should present Post0 as a real creator publishing product, not as a developer-only test utility. The actual uploaded media must not contain Post0 branding or promotional watermarks; captions added to the screen recording itself are separate from the content being posted.
