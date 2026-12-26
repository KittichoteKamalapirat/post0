---
name: post0-slideshow
description: Turn one idea into a photo slideshow and put it on TikTok, Instagram and other channels through Post0. Use when the user asks for a slideshow, carousel or photo post, or wants social posts from a tip, article, product or app.
---

# Post0 slideshow

Take one idea from the user, make 5 to 7 slides, write a caption for each channel, and save the result in Post0 as drafts. Then use the numbers from earlier posts to choose the next idea.

## Before you start

- **Post0 tools.** You need `listPost0Channels`. If it is missing, ask the user to add the MCP server `https://post0.ai/api/mcp-oauth-dynamic` and sign in ([setup for each app](https://post0.ai/mcp)). You can still make the slides without it.
- **Python 3.9 or newer with Pillow 10 or newer** (`python3 -m pip install "pillow>=10"`).

## 1. Agree on the idea

Work out four things. Ask only for what the user has not told you, in one message:

- **Who it is for**, such as people learning a tennis serve.
- **The one thing they will learn or be able to do.**
- **Proof**: the user's own experience, numbers, photos or a source.
- **Which channels** to post to.

Never invent results, reviews, customers or numbers. If the user has no proof, make a how-to slideshow, which needs none.

If they have posted before, call `listPost0Posts`, then `getPost0PostInsights` on recent posts, and suggest an idea close to the one that did best.

## 2. Write the slides

| Slide | Job |
| --- | --- |
| 1 | A hook: a problem the reader has, a surprising fact, or a clear result. Under 10 words. |
| 2 to 5 | One point on each slide. Say it the way you would tell a friend. |
| Last | One thing to do next, such as save this, try it today, or a question to answer. |

- Under 30 words on a slide. Shorter is better.
- Mention the user's product once, near the end, and only where it helps. People share useful posts, not adverts.
- No emoji in slide text, because the font cannot draw them. Emoji are fine in captions.

## 3. Make the images

Write `slides.json`. [references/example.json](references/example.json) is a full example.

| Field | Meaning |
| --- | --- |
| `handle` | The account name at the top of each slide |
| `theme` | `notes` (white), `dark` or `paper` |
| `accent` | Optional brand color, such as `"#0a7cff"` |
| `font` | Optional path to a `.ttf` or `.otf` file. Needed for languages such as Thai, Arabic or Japanese |
| `slides` | 2 to 10 slides |

Each slide takes `title`, `body`, `items` (a list), `numbered` (true for steps), `number` (one big figure), `note` (small text) and `image` (a background photo, darkened behind white text). Use `"type": "hook"` for slide 1. Put stars around words in a title to color them: `"Your toss is *too low*"`. Paths are relative to `slides.json`.

Run the script from this skill's folder:

```bash
python3 scripts/render.py slides.json out/
```

It writes `out/tall/` (1080x1920, for TikTok), `out/feed/` (1080x1350, for Instagram, Facebook, Threads, LinkedIn and X) and `out/preview.jpg`. It stops with a message if a slide has too much text or a character it cannot draw.

**Look at `out/preview.jpg` yourself**, fix what looks wrong, then show it to the user.

## 4. Write the captions

Write one for each channel. Do not paste the same text everywhere.

- **TikTok**: a title up to 90 characters, then 1 to 3 short sentences and 3 to 5 hashtags.
- **Instagram**: the first line repeats the hook. Then add something that is not on the slides, and up to 5 hashtags.
- **LinkedIn, X, Threads, Facebook**: plain sentences and few or no hashtags.

## 5. Save it in Post0

1. Call `listPost0Channels`. Skip channels where `disabled` is true. YouTube does not take photo posts, and Pinterest uses `createPost0PinterestPin` instead.
2. Call `inspectPost0Channel` for each channel. Follow its rules and fill in every required setting.
3. For each image, call `createPost0UploadUrl` with `image/jpeg` and the exact file size in bytes. Upload the file with the headers it returns:

   ```bash
   curl -X PUT -H "Content-Type: image/jpeg" --data-binary @out/tall/slide-01.jpg "<uploadUrl>"
   ```

   If you cannot reach the network from your shell, use `uploadPost0Files` or `uploadWidgetTool` instead.
4. Call `createPost0PhotoPost` once for each channel, with every `fileUrl` in slide order as `download_url`. Use `out/tall/` for TikTok and `out/feed/` for the others.

If a create call fails or times out, call `listPost0Posts` before you try again, so you do not make the same post twice.

**Always start with `type: "draft"`.** Schedule or publish only after the user has seen the slides and captions and said yes to that channel and time. Give the time in their time zone.

On TikTok, `content_posting_method: "UPLOAD"` sends the slideshow to the TikTok app, where the user can add a popular sound and must publish it within 24 hours. `DIRECT_POST` publishes it from Post0. Ask which one they want.

## 6. Learn from the result

Two or three days after a post goes live, call `getPost0PostInsights` and tell the user:

- views, likes, comments, shares and saves
- how it compares with their other posts
- one thing to repeat and one thing to change

Change one thing at a time, such as the hook, so they can tell what made the difference. A single post proves little. Wait for at least five before you call something a pattern.
