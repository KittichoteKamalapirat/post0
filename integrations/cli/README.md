# Post0 CLI

Schedule and publish posts to your Post0 channels from the terminal.

Needs Node.js 20 or newer and a Post0 API key (Post0 Pro, **Settings > Agents & API**).

```sh
curl -fsSLO https://raw.githubusercontent.com/KittichoteKamalapirat/post0/main/integrations/cli/bin/post0.mjs
node post0.mjs login <api-key>
node post0.mjs channels
node post0.mjs post "Pad kra pao in 10 minutes" \
  --to <tiktok-id>,<instagram-id> \
  --media ./pad-kra-pao.mp4 \
  --at 2027-03-01T18:00:00+07:00
```

The CLI is one file with no dependencies. It is not on npm yet.

| Command | What it does |
| --- | --- |
| `login <api-key>` | Saves the key to `~/.config/post0/config.json` |
| `whoami` | Shows the workspace the key belongs to |
| `channels` | Lists connected channels and their ids |
| `upload <file-or-url>` | Uploads an image or video and prints its id and path |
| `post <text> --to <ids>` | Creates a post. Add `--media` (repeat for a carousel), `--at <ISO time>`, `--now` or `--draft` (default), and `--settings '<json>'` for platform settings such as a YouTube `title` |
| `posts [--from] [--until]` | Lists posts in a date range (default: the next 7 days) |
| `delete <post-id>` | Deletes a post and the rest of its group |

`POST0_API_KEY` and `POST0_API_URL` override the saved key and the API base URL (default `https://post0.ai/api`). Add `--json` to any command for raw output.

Full API reference: https://post0.ai/developers
