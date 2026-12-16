# Agent guidance

This is a greenfield project building an MVP. Breaking changes are expected and encouraged when they make the application better. Favor the clearest product flow and data model over compatibility with unfinished behavior.

Read `CLAUDE.md` before changing this repository. It contains the project structure, package manager rules, frontend conventions, and backend layering requirements.

## Working style

Always use poteto-mode for every task in this repository. In Codex, use the installed `poteto-mode` skill. In Claude Code, load the `use-poteto-mode` skill before starting the task.

## Platform API approval status

As of October 1, 2026, the project owner reports that the production API submissions required by this app are approved for these platforms:

- Meta for Instagram
- TikTok
- Google for YouTube

Do not treat platform review as an open blocker for these integrations. Before implementing or testing a flow, confirm that the local environment has the required client identifiers, secrets, redirect URLs, scopes, and platform-specific configuration. Never commit credentials or access tokens.
