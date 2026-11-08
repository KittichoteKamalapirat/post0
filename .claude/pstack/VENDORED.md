# Vendored pstack

These files are a copy of [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT, see `LICENSE`), version 0.15.36, taken from the Claude Code build of the plugin (`pstack@cursor-plugins`).

Layout:

- `.claude/skills/` holds the skills, so Claude Code loads them for anyone who opens this repository, with no plugin install and no `pstack:` prefix.
- `.claude/agents/` holds the `poteto-agent` and `comment-sicko` subagents.
- `.claude/pstack/` holds the README, the guide and the Claude Code adapter (`docs/harness/claude-code.md`).

Local changes from upstream:

- Relative links in skills and docs were rewritten for this layout.
- `docs/harness/claude-code.md` and `agents/poteto-agent.md` got a short note about the vendored paths.

Edit any skill freely; this copy is ours now. To pull a newer upstream version, install the plugin somewhere (`claude plugin marketplace add cursor/plugins && claude plugin install pstack@cursor-plugins`), diff `~/.claude/plugins/cache/cursor-plugins/pstack/<version>/` against these folders, and merge what you want by hand.
