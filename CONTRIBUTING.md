# Contributing to Postdesk

Documentation corrections, tests and focused code changes are welcome.

- Ask setup questions in [GitHub Discussions](https://github.com/Onyx-Dev-Labs/postdesk/discussions). Include the install method and version. Mark the answer that solved the problem.
- Use the [bug form](https://github.com/Onyx-Dev-Labs/postdesk/issues/new?template=bug.yml) for a reproducible problem. Report security concerns [privately](SECURITY.md).
- [Check the roadmap](docs/roadmap.md) before [proposing a feature](https://github.com/Onyx-Dev-Labs/postdesk/issues/new?template=feature.yml). For changes to permissions, services or stored data, discuss the design and recovery path before implementation.

## Local development

Fork the repository and create a branch for your change. Use Node.js 22.19 or newer, npm and the checked-in lockfile. Run the following in the repository root.

```sh
npm ci
npm run build
npm test
npm run test:cloud
npm run test:install
npm run test:ui
```

The UI check needs Chrome with H.264 playback and FFmpeg with libx264 and ffprobe on PATH. Set `CHROME_PATH` to the executable if automatic discovery fails. The tests use temporary data, synthetic accounts and simulated provider responses. Keep them independent of real provider credentials and public posts.

[GitHub Actions](.github/workflows/ci.yml) runs these checks for pull requests and pushes to `main` on Ubuntu 24.04 using the Node.js version in `.node-version`. The Cloudflare tests run locally in Miniflare. The workflow uses read-only repository access, needs no secrets and never deploys.

For interactive testing, run `npm run demo`. After building, run `npm run screenshots` to refresh the README images using fictional data. Rebuild the client after frontend changes and restart the server after backend changes. To test the first-run experience, use an isolated directory for `DATA_DIR` with API delivery paused. Keep all testing local. Use the installed Prettier version to format files you change.

## Where to make changes

| Area                                                 | Entry points                           |
| ---------------------------------------------------- | -------------------------------------- |
| Editor, review, previews, calendar and accessibility | `client/`                              |
| Owner sessions and HTTP routes                       | `server/router.mjs`, `server/http.mjs` |
| SQLite, version checks, delivery and recovery        | `server/core.mjs`, `server/store.mjs`  |
| Agent REST endpoints and MCP tools                   | `server/agents.mjs`, `server/mcp.mjs`  |
| OAuth, image uploads and provider requests           | `server/providers.mjs`                 |
| Cloudflare runtime and deployment                    | `cloud/`, `wrangler*.jsonc`            |
| Demo fixtures                                        | `server/sample.mjs`                    |

## Review dependency updates

[Dependabot](.github/dependabot.yml) checks npm dependencies, pinned GitHub Actions and the optional media processor base image weekly. It opens pull requests for review. Maintainers merge updates manually.

1. Check the upstream release notes, package identity, lockfile diff and any new install scripts or permissions. Keep GitHub Actions pinned to full commit IDs.
2. Wait for CI on the exact proposed commit. For changes to the Dockerfile, also build and exercise the optional media processor with fictional media in isolation. The normal CI job does not build that image.
3. Review migration or rollback implications and update the [changelog](CHANGELOG.md). Security-sensitive details belong in private reporting until disclosure is appropriate.

## Protect your information

Git stores an author and committer email in each commit. To keep your email private, copy the no-reply address from [GitHub email settings](https://github.com/settings/emails) and set it with `git config --local user.email "YOUR_GITHUB_NOREPLY_ADDRESS"` before committing.

Use the screenshot script for public documentation. It starts a temporary workspace with sample data and blocks external browser requests. Never capture your live workspace for the README. Inspect the staged files with `git diff --cached` and run `gitleaks git --redact --staged` if you have Gitleaks installed.

## Before submitting a pull request

- Describe the behavior you changed and how to reproduce the original problem. Include the checks you ran and any remaining limitations.
- Add regression coverage. For UI work, include desktop and narrow-screen screenshots using fictional data. Check keyboard access and labels.
- Preserve the owner's approval boundary. A writer cannot approve a send. Opening an X composer never proves a post was published. A stale edit must invalidate the reviewed version.
- Cover failure cases when changing provider code. Preserve successful receipts and stop on ambiguous delivery. Document any new external requests, permissions, charges, configuration, data migrations and recovery steps.
- Review the diff for secrets, local paths, session state, browser profiles, draft content and database files. Keep these out of commits, screenshots and issue reports.

Contributions are accepted under the project's [MIT License](LICENSE).
