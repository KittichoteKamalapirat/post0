# ChatGPT plugin: releasing a new version

How the Post0 ChatGPT plugin (OpenAI plugin directory) is versioned, reviewed and
published. Read this before changing ChatGPT tools or uploading a new package.

## What is where

| Thing | Value |
|---|---|
| Portal | https://platform.openai.com/plugins/manage/plugin_asdk_app_6b158751514881919544f96a46cfcd29 (Personal org, Default project) |
| Reviewed MCP URL | `https://post0.ai/api/mcp-oauth-chatgpt` (the `'chatgpt'` variant in `libraries/nestjs-libraries/src/chat/post0-mcp-tools.service.ts`) |
| Public MCP URL (not reviewed) | `https://post0.ai/api/mcp-oauth-dynamic` (`'public'` variant: adds the upload URL tool, the upload widget and server instructions) |
| Package source | `plugins/post0/` (`plugin.json`, `mcp.json`, skill, assets). The uploaded ZIP holds these files at its root. |
| Category | Productivity (Business is rejected as invalid) |

## Version history

| Version | Published | What changed |
|---|---|---|
| 1.0.2 | 2026-12-12 | Video posts, Pinterest Pins, profile, channels, channel inspection |
| 1.0.3 | 2026-12-19 | `createPost0PhotoPost` (single photo or carousel from attached images); `firstComment` and `coverFile` on `createPost0VideoPost`; Instagram feed aspect-ratio check |

Add a row each time a version is published. `plugins/post0/plugin.json` on develop may
already carry the next, unreleased version number (1.1.0 as of 2026-12-19); the portal
overview shows what is actually live.

## Which account where

- **OpenAI portal**: Shane's own OpenAI account. Never the reviewer account.
- **Portal Connect / Reconnect (Post0 sign-in popup)**: any Post0 account. It only lets
  OpenAI read the tool list, and every account sees the same tools. Use whichever is
  already signed in to post0.ai in that browser.
- **Review information (login for OpenAI's testers)**: the reviewer account (the YouTube
  review login, workspace with TikTok "kittishane" and YouTube "Post0 Tester"). Google's
  YouTube review also uses it: don't change its password or channels. Shane types the
  password; agents never do. The test cases in `plugin.json` must only need those two
  channels.
- **Using Post0 in ChatGPT day to day**: your own Post0 account.

## Release steps

1. Change the ChatGPT tools on develop, deploy to dev.post0.ai, and test them from a
   ChatGPT plugin pointed at `https://dev.post0.ai/api/mcp-oauth-chatgpt`.
2. Merge the same change to main. It is safe to deploy before review: OpenAI keeps serving
   the approved tool definitions to users until a new version is approved, and new tools
   stay hidden until then.
3. Bump `version` in `plugins/post0/plugin.json` (every upload needs a new version), update
   descriptions, test cases and `publication.release_notes`, and run
   `node plugins/post0/scripts/validate.mjs`. Build the ZIP from the files in
   `plugins/post0/` and compare checksums if you copy it anywhere.
4. Portal, MCP tab: click **Rescan** once production is live. If it says "Reconnect to
   scan" or "Setup needed", the portal's Post0 token expired: click **Reconnect** (a
   person must click it, the popup is blocked for agents), sign in, then Rescan. Check that
   the tool list matches and there are no findings.
5. Metadata & skills tab: **Upload new version** with the ZIP (a person picks the file).
   Wait for the skill check, then check findings. "We couldn't confirm the selected
   category" is non-blocking.
6. **Submit for review**. Shane ticks the attestations and submits.
7. When the overview shows **Ready to publish**, Shane clicks **Publish** (or tells the
   agent to). Users don't need to reconnect after a publish; ChatGPT may cache the old
   tool list until a new chat or app refresh.

## Rules while a version is in review

- Don't change the `'chatgpt'` variant's tools, schemas or descriptions on main until the
  version in review is approved and published. The reviewed definitions must match what
  post0.ai serves.
- New ChatGPT-facing tools go to develop first and ship in the next version.

## Known pitfalls

- The portal's OAuth sends no `resource` parameter, so the ChatGPT endpoint must accept
  tokens bound to the dynamic resource (PRs #107/#108).
- Domain verification reads `OPENAI_APP_CHALLANGE` (spelling is real) on the Railway
  service, served at `/.well-known/openai-apps-challenge` on the site root.
- ChatGPT video ingestion accepts only real MP4 files; a QuickTime file named `.MP4` is
  refused.
- Reviewers really run write tools. Test cases should create drafts, not public posts.
