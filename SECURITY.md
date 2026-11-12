# Security Policy

Post0 ([post0.ai](https://post0.ai)) takes the security of its users' accounts and data seriously. This page explains how to report a vulnerability and what to expect after you do.

## Scope

- This repository (github.com/KittichoteKamalapirat/post0)
- The hosted service at post0.ai, including its API, MCP server and OAuth endpoints
- The Post0 iOS app and the Post0 plugins in `plugins/`

Post0 is a fork of [Postiz](https://github.com/gitroomhq/postiz-app). If a vulnerability is in code shared with upstream Postiz, please also report it to the Postiz maintainers through their [security policy](https://github.com/gitroomhq/postiz-app/blob/main/SECURITY.md).

Out of scope: third-party dependencies (unless Post0's own use of them is exploitable), self-hosted instances you configure yourself, denial-of-service or brute-force testing, social engineering, and missing hardening with no demonstrated impact.

## Supported versions

Only the latest version on `main` (which is what post0.ai runs) receives security fixes.

## Reporting a vulnerability

Please do not open a public GitHub issue for security problems.

Report privately by either:

- using GitHub's [private vulnerability reporting](https://github.com/KittichoteKamalapirat/post0/security/advisories/new), or
- emailing [hello@post0.ai](mailto:hello@post0.ai) with the subject "Security".

Include a clear description, steps to reproduce, a proof of concept where possible, and the impact you observed. Reports that are AI-assisted are welcome as long as you have verified them and include reproduction steps.

## What to expect

- Acknowledgment within 72 hours
- An initial assessment within 7 days
- A fix for critical issues as fast as possible, and we will keep you updated until it ships

Please give us a reasonable window to fix the issue before disclosing it publicly, and do not access or modify data that is not yours while testing. We are happy to credit you once the fix is released.
