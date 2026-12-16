# Post0 design system

Post0 helps creators see what is going live, prepare media, and publish confidently across channels. Use this guide for shared visual decisions. The [iOS guide](apps/ios/DESIGN.md) covers SwiftUI and screen behavior. Existing web surfaces can adopt these rules as they change.

## Visual direction

Use a restrained Scandinavian palette, clean sans-serif type, aligned edges and generous space around the main task. Let the creator's work provide the strongest color and the first point of focus. Give calendars and media the space they need, even when that means dropping the regular page inset.

| Role | Treatment | Examples |
| --- | --- | --- |
| Primary interaction | Near-black ink, white on a filled control | Create a post, Review post, selected switch |
| Secondary interaction | Ink on a light surface, subtle outline when needed | Schedule, Add channel, navigation |
| Selection | Ink underline, check or border with an optional quiet fill | Calendar/List, chosen plan, progress |
| Surface | Warm off-white canvas, white content, thin neutral separators | Workspace, editor, plan rows |
| Status | Tailwind Emerald 500 (`#00BC7D`) for connected and success marks, amber for work in progress, blue for scheduled, red for failure | Published, Processing, Scheduled, Failed |
| Destructive action | Native destructive styling, explicit verb and confirmation | Delete draft, cancel a scheduled post |
| Identity | Original platform colors inside provider marks and small calendar indicators | YouTube, Instagram, TikTok |

Post0 has **no red interaction accent**. Use neutral symbols for add, media, plan benefits, trial milestones and account actions. Keep original colors in photography, the seagull and provider artwork. Pair status color with text or an accessible symbol. A red YouTube mark describes a destination. A failed post also needs the word “Failed” and a recovery action.

Use a 22% corner radius on square platform tiles. Preserve YouTube’s original play button silhouette and keep account photos circular. For small success labels, use ink on iOS and Emerald 800 on the web.

## Composition

- Keep one dominant action per task. Give secondary actions quieter treatment and enough room to tap.
- Lead with a preview when media exists. Preserve the source aspect ratio in the editor and review. Crop only illustrative covers and compact thumbnails.
- Use the month to answer “When?” and the list to answer “What happened?” Keep the switch visible and remember the last choice.
- Show the destination, account, time and relevant posting restrictions before submission. Separate failed destinations from successful ones.
- Use the seagull for welcome, empty, recovery and completion moments. Keep routine workspaces focused on posts.
- Write short, specific labels in sentence case. Distinguish a local draft, a synced draft, a scheduled post and a published post. Show a retry only when it is safe.

## Reviewing a change

Check normal, empty, loading, error and partial-success states. Review long captions, small devices, accessibility text sizes, Reduce Motion and slow media loads. Check that the first and last rows remain reachable above fixed actions. Use sample accounts and media in public screenshots. Keep the implementation and platform guide together when a shared visual rule changes.
