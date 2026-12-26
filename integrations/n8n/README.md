# n8n-nodes-post0

An [n8n](https://n8n.io) community node for [Post0](https://post0.ai). Use it to draft, schedule or publish posts to TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest from any workflow, for example a new row in a sheet, an RSS item or a finished render.

## Install

The node is not on npm yet. On a self-hosted n8n, clone this repository and build the node (see Build), then run `npm install <path to integrations/n8n>` in `~/.n8n/custom` and restart n8n.

## Credentials

Create a **Post0 API** credential with the API key from Post0 **Settings > Agents & API** (Post0 Pro). Leave the API URL as `https://post0.ai/api` unless you host Post0 yourself.

## Operations

| Resource | Operation | Notes |
| --- | --- | --- |
| Post | Create | Pick channels, write the text, choose draft, schedule or publish now. Media URLs are copied into Post0 first. Platform settings (JSON) go to every channel, for example `{"post_type": "post"}` for Instagram (required there) or `{"title": "My video"}` for YouTube. |
| Post | Get Many | Posts between two dates |
| Post | Delete | Deletes the post and the rest of its group |
| Channel | Get Many | Connected channels with their ids |
| Media | Upload From URL / Upload Binary | Returns `id` and `path` to use in a post |

## Build

```sh
npm install
npm run build
```

API reference: https://post0.ai/developers
