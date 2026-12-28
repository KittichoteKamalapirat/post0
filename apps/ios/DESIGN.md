# Post0 iOS design

[Post0Design.swift](Shared/Post0Design.swift) defines SwiftUI roles, the button styles and the shared modifiers. Reuse a role when it expresses the same purpose. Add a named role there when a new purpose needs a distinct treatment.

## Tokens at a glance

| Kind | SwiftUI names and use |
| --- | --- |
| Text | `ink` for titles, actions and symbols. `muted` for supporting text. Use system secondary labels when the native control owns contrast. |
| Surfaces | `canvas` behind every screen and sheet, `card` for raised surfaces (never `.white`), `border`, `quietFill` for neutral icon wells and `selectedFill` for chosen plans |
| Actions | `actionFill`, `actionText`, `disabledFill` and `disabledText`. `Post0PrimaryButtonStyle` is the filled capsule and `Post0SecondaryButtonStyle` the outlined one. Both are full width, `actionHeight` tall, `.headline` and own the disabled look. |
| Status | `scheduled`, `attention`, `success`, `failure` paired with readable labels. Never system `.red`, `.blue` or `.gray`. |
| Provider | `instagram`, `tiktok`, `youtube` for small calendar indicators. These are examples. Use bundled artwork for all native providers listed in `Provider`. |
| Dimensions | `touchTarget` 44 pt, `actionHeight` 52 pt, `pagePadding` 20 pt on every screen, `cardRadius` 18 pt for cards, `heroRadius` 24 pt for hero media, `fieldRadius` 12 pt for fields, thumbnails and small inner surfaces. Corners are `.continuous`. |
| Scrolling | `scrollFade` 16 pt, the fade on a pinned bar's inner edge |
| YouTube | `youtubeMinHeight` 20 pt and `youtubeAspect` 1.42:1 |
| Welcome | `storyAspect` 9:16 and a six-second delivery cycle. Respect Reduce Motion. |

## Shared components

Use San Francisco and semantic styles for body text, captions and controls. Use bold, rounded display type sparingly for onboarding. Support Dynamic Type and provide a readable full-detail route when the grid needs compact time labels. This release uses light surfaces. Test both system appearance preferences before changing that policy.

Use the primary style for every filled action and the secondary style for every outlined alternative, such as Schedule, Retry or Copy. Don't draw a capsule by hand or dim a disabled button with opacity. Place pinned actions in a safe-area inset or a separate layout row. Use native switch behavior with ink tint. A selected tab has an underline and the selected accessibility trait. Give icon-only buttons a spoken label and a 44 pt target.

Shared modifiers:

- `post0Field()` is the one text field and editor surface: `card` fill, `border` stroke and `fieldRadius` corners.
- `post0PinnedBar(.top)` or `post0PinnedBar(.bottom)` goes on every custom header and pinned action bar. Canvas sits behind the bar, and its inner edge fades over `scrollFade`, so content never shows through or ends in a hard clip.
- `post0NavigationBar()` gives a system navigation bar an opaque canvas background.

Controls:

- **Back.** Use the system back button. Where a custom one is needed, use a `chevron.backward` glyph labelled "Back", never a text arrow.
- **Dismiss.** A sheet closes with a trailing `confirmationAction` "Done". When it also has a cancel action, "Cancel" is the leading `cancellationAction`. A full-screen cover closes with a trailing `xmark` labelled "Close".
- **Sheets.** Every sheet sets `presentationBackground(Post0Design.canvas)`. Its detents never cut a row in half.
- **Destructive.** Use `Button(role: .destructive)` in a list row, an alert or a confirmation dialog. Never a popover or a custom red or amber control.

Text uses semantic styles so it scales with Dynamic Type. Only icon-only glyphs keep a fixed size. At accessibility sizes, a row that puts two pieces of text side by side switches to a vertical layout, using `AnyLayout` on `dynamicTypeSize.isAccessibilitySize`. Words never break mid-word. The month grid may cap its type size because the day agenda shows every detail at full size. Supporting text uses `muted` outside native controls, and hints in a left-aligned layout are leading-aligned.

Use neutral ink for plus signs, photo and video pickers, progress steps, plan benefits, trial icons, prices and selection outlines. Use native destructive roles for destructive confirmations. Draw every platform mark with `ChannelIcon`, which rounds square artwork with a continuous radius of 22% of its size. Preserve provider colors and the rounded `PlatformYouTube` mark with aspect fit. Never clip, crop, recolor or fade it. `ChannelIcon` draws it at least 20 pt tall, so it is wider than the square marks, and a row or avatar grows around it rather than shrinking it. This follows Google's YouTube branding rules from the November 2026 API audit. The month grid shows no platform marks, and the day agenda shows them at full size. Keep the branded sign-in controls intact.

## Screen behavior

- **Tabs.** Posts, Ideas, Grow and Account, with the same names, order and icons as the website's bar on phones. Posts holds Calendar and List, Ideas holds Inspiration, Grow holds Analytics, and Account is Settings with the channels. The header names the open page. The floating plus button writes a post on Posts and Grow, and saves a link on Ideas. Account has none. Settings is a sheet, opened by a gear, only before someone signs in.
- **Workspace.** Start with Calendar and remember explicit Calendar/List choices. Center the view switch in one row with the channel filter at the trailing edge. The filter keeps its place, hidden, where it does not apply, so the row never shifts. Scrolling content clears the floating plus button. Saving a draft may open List temporarily. Keep the user's preference.
- **Inspiration.** The Ideas tab holds videos saved from Instagram, TikTok and YouTube. Opening it never changes the remembered Calendar or List choice. Show a two-column grid of 4:5 covers with the platform mark, title, creator and a Used label. A video with no cover, title or creator still shows its platform mark and a name such as "Instagram video". Filter chips cover platform and Not used yet, and the filter button at the trailing edge picks one channel. The plus button opens Save a link on this tab. Removing a video offers Undo, and a note the person typed stays until the server has it.
- **Month.** Use seven equal columns and six weeks from the locale's first weekday. All six weeks fit on an iPhone SE. Show adjacent dates in a quieter style. Include their posts in the data request. Each row shows a compact thumbnail and local time. For overflow, show the remaining count. Tap a date for the full agenda.
- **Composer and review.** Use `MediaPreview` for the current item. Fit a portrait video in roughly half the available width, with a height cap. Respect each photo's dimensions as the carousel moves. Keep caption and channel controls reachable. Collapse advanced settings by provider.
- **Welcome.** Unfold starts with three 9:16 creator covers and their badges. The covers fold into one post, then the eight channels in `Provider` confirm delivery in sequence. Change the photos as the cards reopen every six seconds. With Reduce Motion, hold the completed view. The CTA stays available throughout.
- **Account and Pro.** Show the complete seagull silhouette directly on the page without a circular backing. Use neutral plan surfaces and an ink checkmark with a border for the chosen plan. Show actual StoreKit price, duration, eligibility and renewal terms when available. Label fixture prices as previews. Keep restoration and legal links accessible.
- **Channel connection.** Start with one Add channel action. Use three example icons around the seagull. Show all eight `Provider` choices in the bottom sheet with their original icons. Label Facebook Pages explicitly so creators know which accounts they can connect. Use a text-only Post0 header above the welcome artwork. Use Tailwind Emerald 500 (#00BC7D) for connection checks and success marks. Both `connected` and `success` share this color. Keep small success labels in ink. Show connected accounts on the page, with Continue as the primary action and Add another channel as a secondary option.
- **Published posts.** A row opens details. The trailing arrow opens the original post in one tap. Keep its 14 pt glyph secondary, without a circular fill, inside a 44 pt target. Repeat the action in details with the platform name. Show it only for a published post with a matching HTTPS permalink. A channel profile or TikTok inbox URL does not identify the post.
- **Home Screen widgets.** Day list (small, medium, large) and Next post (small, medium) show what Post0 publishes today, or tomorrow once today is done. Use the hat from the app icon, never the bird, for empty and signed-out states. Show a thumbnail on every row. A post to several channels is one row with stacked platform icons that overlap by a third of their size, with 25% corners and a 1 px separator, first on top and YouTube first. Never crop, recolor or fade the YouTube mark. Small icons are accepted here and nowhere else. Show `checkmark.circle.fill` in `success` only when the server said published. Show a failed post as the word "Failed". A post whose time passed without confirmation stays neutral. Titles truncate with `lineLimit`, never by character count. Text scales with Dynamic Type up to xxxLarge. Mark post titles `privacySensitive`.
- **Publishing.** Show results per destination. Give failures specific recovery guidance. Do not offer automatic retries for ambiguous outcomes. Keep drafts recoverable when the network is unavailable.

## Validation

Run the Post0 scheme's unit and UI tests on an iPhone simulator. Review the calendar, mixed-orientation carousel, onboarding, Pro and trial screenshots together. Verify controls with VoiceOver and a large content size, including the six-week layout on a small phone. A source check cannot establish visual quality or accessibility.
