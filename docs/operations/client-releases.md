# Client releases: iPhone app and ChatGPT plugin

What users have today in the App Store and in ChatGPT, and which account to use
where. The repository cannot show this on its own, so read this page before
answering "what is live?" and update it in the same task as every release.

## Live versions

| Client | Live version | Source | Confirmed |
| --- | --- | --- | --- |
| iPhone app | 1.0 (7), uploaded December 16, 2026 | `release/ios-1-build7`, commit `020116fde` | Project owner, December 19, 2026 |
| ChatGPT plugin | Published. Version not recorded; 1.0.3 was the last package prepared | `plugins/post0/` | Project owner, December 19, 2026 |

Build numbers in `apps/ios/Post0/Resources/Info.plist` and the version in
`plugins/post0/plugin.json` can be behind what is live. App Store Connect and the
OpenAI portal are the source of truth.

## iPhone app

- As of December 19, 2026, commit `020116fde` is on neither `main` nor `develop`.
  It holds the privacy manifest entries for collected data and removes the link
  to web billing for web subscribers. Bring it in before building the next
  release, or those changes are lost.
- The next upload needs build 8 or higher, and a version above 1.0.

## ChatGPT plugin

- Portal: <https://platform.openai.com/plugins>
- Submission package: `plugins/post0/`. Setup and checks are in its `README.md`.
- MCP endpoint: `https://post0.ai/api/mcp-oauth-chatgpt`. It serves `main`, so a
  merge that changes its tools changes the live plugin before OpenAI reviews it.
  Submit a new plugin version with such a change.

### Which account to use

| Where | Account |
| --- | --- |
| OpenAI portal sign-in | The owner's OpenAI account |
| Post0 sign-in opened by Connect or Reconnect in the portal | Post0 reviewer account |
| Reviewer credentials in the submission form | Post0 reviewer account |
| Using Post0 in ChatGPT day to day | The owner's own Post0 account |

If the browser is already signed in to post0.ai, sign out before clicking Connect.
Otherwise the portal connects that account instead of the reviewer account.

The reviewer workspace has one TikTok channel (kittishane, a real account) and one
YouTube channel (Post0 Tester). It has no Instagram channel, so reviewers cannot
test first comments there. Never put the reviewer password in this repository.

### Releasing a version

1. Merge and deploy the tool changes to production.
2. Upload the new package in the portal, then click Rescan and check that the tool
   list matches the package.
3. Submit for review. Approval does not publish the version.
4. When the portal shows the version as ready, the owner clicks Publish.
5. Update the live versions table above.
