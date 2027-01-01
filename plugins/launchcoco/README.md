# Launchcoco plugin

The package for OpenAI's plugin directory (ChatGPT and Codex). Claude's directory
takes the same MCP URL and no package:

```text
https://launchcoco.com/api/mcp-launchcoco
```

The server is part of the Post0 backend (`startMcp` in
`libraries/nestjs-libraries/src/chat/start.mcp.ts`, tools in `launchpadSiteTools`)
and is on only while `POST0_LAUNCHPAD_URL` is set. Sign-in is Post0's, but its
tokens work only here.

## Submit

1. Check the package, then zip the files at the root of the ZIP:

   ```bash
   node plugins/launchcoco/scripts/validate.mjs
   (cd plugins/launchcoco && zip -r ../../launchcoco-plugin.zip plugin.json mcp.json skills assets)
   ```

2. Add the address of the demo video as `review.demo_recording_url`, and raise
   `version` on every upload.
3. Put OpenAI's domain token in `POST0_LAUNCHPAD_OPENAI_CHALLENGE` on the
   frontend. It is served at `https://launchcoco.com/.well-known/openai-apps-challenge`.
   Post0's own plugin has its own token, `OPENAI_APP_CHALLANGE`.

The review cases launch a real page of Post0 and take it off again. After a
review, check that it does not wait for the next Monday.
