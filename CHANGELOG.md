# Changelog

[Releases](https://github.com/Onyx-Dev-Labs/postdesk/releases) · [Upgrade instructions](docs/upgrade.md) · [Roadmap](docs/roadmap.md)

## Unreleased

- Added owner-approved X reply sending through the selected account’s saved connection, with a Chrome extension fallback when X blocks the reply.
- Replaced the X reply extension fallback with X’s own reply composer and two owner buttons: **It posted** and **It didn't post**.
- Optional Cloudflare Access owner sessions: a verified Access JWT for a configured owner email can open the workspace without a second password prompt. Password login stays available. Writer `/v2` authentication is unchanged.

## [v0.4.0-beta.2](https://github.com/Onyx-Dev-Labs/postdesk/releases/tag/v0.4.0-beta.2) · 2026-12-27

- Updated project links and the Cloudflare deploy button for the move to Onyx Dev Labs.

- Added optional aggregate GitHub clicks, deploy clicks and walkthrough activity in owner-only website reports.
- Clarified Cloudflare GitHub setup, private repository selection and build token permissions.
- Added bug and feature forms, a public roadmap, dependency update proposals and upgrade instructions.
- Added [writer connection examples](docs/agent-examples.md) for Grokbot, Claude Code, Cursor and other MCP clients.

[Compare beta 1 and beta 2](https://github.com/Onyx-Dev-Labs/postdesk/compare/v0.4.0-beta.1...v0.4.0-beta.2).

## [v0.4.0-beta.1](https://github.com/Onyx-Dev-Labs/postdesk/releases/tag/v0.4.0-beta.1) · 2026-12-25

First public beta for self-hosting.

- Try the editor, calendar and analytics with fictional profiles using `npm run demo`. A setup wizard guides new owners through their first private draft.
- Connect multiple X profiles and LinkedIn destinations. Review drafts, comments and revisions before scheduling posts. Writers start with draft access. Automatic X publishing requires an explicit grant for a specific writer and account.
- Connect agents through REST, hosted MCP or a local bridge. Subscribe to signed webhooks for draft and delivery updates.
- Run on Node.js or deploy a text workspace to Cloudflare. Media on Cloudflare requires [additional configuration](docs/cloudflare.md#enable-media).
- Run build, application, Worker, clean install and browser checks in GitHub Actions.

X API calls may incur charges. Some replies must be finished on X. Opening the composer leaves the reply unverified. LinkedIn member analytics requires a separately approved application. See [provider setup](docs/providers.md) and [analytics](docs/analytics.md) before enabling external calls.
