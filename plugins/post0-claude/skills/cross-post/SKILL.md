---
name: cross-post
description: Post, schedule or draft a video, photos or text on one or more social channels through Post0. Use when the user wants to publish, cross-post or schedule something to TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X or Pinterest.
---

# Cross-post with Post0

Needs the Post0 connector. If its tools are missing, ask the user to connect Post0 under Connectors on this plugin's page.

## 1. Pick the channels

Call `listPost0Channels` and skip any with `disabled: true`. If the user has two accounts on the same platform, or several brands, ask which one. If a platform they named is not connected, say so: channels are connected in the Post0 app, not here.

Call `inspectPost0Channel` for each channel you will use. Follow its rules and caption limit, and fill in every required setting. Ask the user about choices that are theirs, such as TikTok privacy and whether the post is paid promotion. Never guess those.

| Content | Tool | Channels |
| --- | --- | --- |
| One video | `createPost0VideoPost` | All except Pinterest |
| 1 to 35 photos, in order | `createPost0PhotoPost` | All except YouTube and Pinterest |
| Text only | `createPost0TextPost` | LinkedIn, X, Threads, Facebook |
| An image or video Pin | `createPost0PinterestPin` | Pinterest. Needs a board, and a cover image for a video |

## 2. Get the media in

Images are JPEG, PNG or WebP up to 10 MB. Videos are MP4 up to 1 GB. Use the first way that fits:

- **A public https link**: pass it as `download_url`.
- **A file attached in the chat**: call `uploadPost0Files` if this app can send attached files to tools. If it cannot, or that fails, call `uploadWidgetTool` and ask the user to drop the same file into the box.
- **A file on the computer, when you have a shell**: call `createPost0UploadUrl` and upload the file as it describes.

After the first post is created, pass the media path it returned as `download_url` for the other channels. Do not upload the same file again.

## 3. Write a caption for each channel

Write in the user's own voice, and do not paste one caption everywhere. Use only facts the user gave you or that you can see in the media. Never invent results, prices, reviews or numbers.

## 4. Save drafts, then ask

Create one post per channel with `type: "draft"`. Then show a short table with the channel, the caption and the time, and ask for a yes.

If the user already gave you the channels, the final text and the time, you can use `type: "schedule"` or `"now"` straight away.

- Work out times in the user's time zone. Send them as UTC, and repeat them to the user in their own time zone.
- To change the caption or time of a draft or scheduled post, call `updatePost0Post`. A draft stays a draft.
- To schedule or publish a saved draft, create the post again with `type: "schedule"` or `"now"` and the same media path. After that works, remove the old draft with `deletePost0Post`, and tell the user you did.

If a create call fails or times out, call `listPost0Posts` over the right dates before you try again, so nothing goes out twice.

## 5. Report

Say which channels have a draft, which are scheduled and for when, and which failed and why. Do not say a post is live unless Post0 says it is published.
