# Post0 iOS design

Follow the [shared design guide](../../DESIGN.md). [Post0Design.swift](Shared/Post0Design.swift) defines SwiftUI roles and the primary button style. Reuse a role when it expresses the same purpose. Add a named role there when a new purpose needs a distinct treatment.

## Tokens at a glance

| Kind | SwiftUI names and use |
| --- | --- |
| Text | `ink` for titles, actions and symbols. `muted` for supporting text. Use system secondary labels when the native control owns contrast. |
| Surfaces | `canvas`, `card`, `border`, `quietFill` for neutral icon wells and `selectedFill` for chosen plans |
| Actions | `actionFill`, `actionText`, `Post0PrimaryButtonStyle` for a native filled capsule |
| Status | `scheduled`, `attention`, `success`, `failure` paired with readable labels |
| Provider | `instagram`, `tiktok`, `youtube` for small calendar indicators. These are examples. Use bundled artwork for all native providers listed in `Provider`. |
| Dimensions | `touchTarget` 44 pt, `actionHeight` 52 pt, `pagePadding` 20 pt, `cardRadius` 18 pt, `heroRadius` 24 pt |
| Welcome | `storyAspect` 9:16 and a six-second delivery cycle. Respect Reduce Motion. |

## Shared components

Use San Francisco and semantic styles for body text, captions and controls. Use bold, rounded display type sparingly for onboarding. Support Dynamic Type and provide a readable full-detail route when the grid needs compact time labels. This release uses light surfaces. Test both system appearance preferences before changing that policy.

Apply the primary style to a full-width label for the main standalone action. Place pinned actions in a safe-area inset or a separate layout row. Keep alternatives outlined or unfilled. Use native switch behavior with ink tint. A selected tab has an underline and the selected accessibility trait. Give icon-only buttons a spoken label and a 44 pt target.

Use neutral ink for plus signs, photo and video pickers, progress steps, plan benefits, trial icons, prices and selection outlines. Use native destructive roles for destructive confirmations. Preserve provider colors and the rounded `PlatformYouTube` mark with aspect fit. Avoid clipping it into a square. Keep the branded sign-in controls intact.

## Screen behavior

- **Workspace.** Start with Calendar and remember explicit Calendar/List choices. Center the view switch in one row with Settings at the trailing edge. Leave the leading edge clear. Saving a draft may open List temporarily. Keep the user's preference.
- **Inspiration.** The third tab beside Calendar and List holds videos saved from Instagram, TikTok and YouTube. Opening it never changes the remembered Calendar or List choice. Show a two-column grid of 4:5 covers with the platform mark, title, creator and a Used label. A video with no cover, title or creator still shows its platform mark and a name such as "Instagram video". Filter chips cover platform and Not used yet, and the filter button at the trailing edge picks one channel. The plus button opens Save a link on this tab. Removing a video offers Undo, and a note the person typed stays until the server has it.
- **Month.** Use seven equal columns and six weeks from the locale's first weekday. Show adjacent dates in a quieter style. Include their posts in the data request. Each row shows a compact thumbnail and local time. For overflow, show the remaining count. Tap a date for the full agenda.
- **Composer and review.** Use `MediaPreview` for the current item. Fit a portrait video in roughly half the available width, with a height cap. Respect each photo's dimensions as the carousel moves. Keep caption and channel controls reachable. Collapse advanced settings by provider.
- **Welcome.** Unfold starts with three 9:16 creator covers and their badges. The covers fold into one post, then seven channels confirm delivery in sequence. Change the photos as the cards reopen every six seconds. With Reduce Motion, hold the completed view. The CTA stays available throughout.
- **Account and Pro.** Show the complete seagull silhouette directly on the page without a circular backing. Use neutral plan surfaces and an ink checkmark with a border for the chosen plan. Show actual StoreKit price, duration, eligibility and renewal terms when available. Label fixture prices as previews. Keep restoration and legal links accessible.
- **Channel connection.** Start with one Add channel action. Use three example icons around the seagull. Show all seven choices in the bottom sheet with their original icons. Label Facebook Pages explicitly so creators know which accounts they can connect. Use a text-only Post0 header above the welcome artwork. Use Tailwind Emerald 500 (#00BC7D) for connection checks and success marks. Both `connected` and `success` share this color. Keep small success labels in ink. Show connected accounts on the page, with Continue as the primary action and Add another channel as a secondary option.
- **Published posts.** A row opens details. The trailing arrow opens the original post in one tap. Keep its 14 pt glyph secondary, without a circular fill, inside a 44 pt target. Repeat the action in details with the platform name. Show it only for a published post with a matching HTTPS permalink. A channel profile or TikTok inbox URL does not identify the post.
- **Home Screen widgets.** Day list (small, medium, large) and Next post (small, medium) show what Post0 publishes today, or tomorrow once today is done. Use the hat from the app icon, never the bird, for empty and signed-out states. Show a thumbnail on every row. A post to several channels is one row with stacked platform icons that overlap by a third of their size, with 25% corners and a 1 px separator, first on top and YouTube first. Never crop, recolor or fade the YouTube mark. Small icons are accepted here and nowhere else. Show `checkmark.circle.fill` in `success` only when the server said published. Show a failed post as the word "Failed". A post whose time passed without confirmation stays neutral. Titles truncate with `lineLimit`, never by character count. Text scales with Dynamic Type up to xxxLarge. Mark post titles `privacySensitive`.
- **Publishing.** Show results per destination. Give failures specific recovery guidance. Do not offer automatic retries for ambiguous outcomes. Keep drafts recoverable when the network is unavailable.

## Validation

Run `node scripts/check-ios-design-system.mjs` from the repository root. Run the Post0 scheme's unit and UI tests on an iPhone simulator. Review the calendar, mixed-orientation carousel, onboarding, Pro and trial screenshots together. Verify controls with VoiceOver and a large content size, including the six-week layout on a small phone. A source check cannot establish visual quality or accessibility.

Use ChannelIcon for platform marks. Keep the YouTube pill intact and round square artwork with a continuous radius of 22% of the icon size.
