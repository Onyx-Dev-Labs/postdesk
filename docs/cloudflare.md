# Run Postdesk on Cloudflare

Postdesk runs one private workspace per Worker. A single SQLite-backed Durable Object holds accounts, grants, drafts, sessions, OAuth state and delivery receipts. An alarm wakes it for the next approved job or cleanup. The Mac running your browser can be offline. An agent still needs its own running host or scheduler.

## Choose the installation

- **New text workspace.** [Deploy with Wrangler](#deploy-with-wrangler) to control the deployment token, or [connect GitHub](#connect-github) for automatic deployments. Both start with the root `wrangler.jsonc`. They support text, threads, approvals and scheduling without Docker or R2. File uploads start off. Small X and LinkedIn profile thumbnails are cached automatically.
- **Existing Worker.** Follow the [upgrade guide](upgrade.md#cloudflare-worker). The deploy button creates a new installation.
- **Small media on Workers Free.** Follow [SQLite media setup](free-media.md) to enable images up to 5 MB and H.264 MP4 files up to 32 MB. The shared attachment quota is 512 MB.
- **Full image processing, larger videos or a local migration.** Use the [media configuration](#enable-media). For a migration, prepare the [offline backup](migration.md) first. Use the original encryption key on the first request. Creating a blank workspace with a different key will prevent import.

## Deploy with Wrangler

Use this path for a **new text-only workspace** in a Workers Free account with a `workers.dev` subdomain already set up. We verified the first deployment and an update with just **Account → Workers Scripts → Edit** on one account. A test draft survived the update and delivery stayed paused. This test covered the Worker, static assets and SQLite Durable Object. Git builds, custom domains, Access configuration and media were outside its scope.

### Build and choose a new Worker name

On a trusted machine with Node.js 22.19 or newer, open Bash in the root of a clean [Postdesk checkout](https://github.com/Onyx-Dev-Labs/postdesk). Build before entering any credentials.

```bash
npm ci && npm run build
```

Check the target account for an unused Worker name. Replace `your-unused-worker-name` below. **An existing name can update a live Worker.** This creates a Git-ignored config, preserves the shipped bindings and migrations, and refuses to overwrite a previous local file.

```bash
node --input-type=module <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs'
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
config.name = 'your-unused-worker-name'
if (config.name.startsWith('your-unused-')) throw Error('Choose an unused Worker name')
config.workers_dev = true
config.vars = { ...config.vars, POSTDESK_PAUSED: 'true' }
writeFileSync('wrangler.local.text.jsonc', JSON.stringify(config, null, 2), { flag: 'wx' })
NODE
```

### Prepare the workspace secrets

For a fresh installation, this command generates the two [Worker secrets](#secrets-and-access) outside the checkout without printing them. It stops if the file already exists. Skip it for a migration or update. **Keep a separate protected backup** in a password manager. You need the owner password to sign in and the original encryption key to recover data.

```bash
node --input-type=module <<'NODE'
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
const dir = homedir() + '/.config/postdesk'
mkdirSync(dir, { recursive: true, mode: 0o700 })
writeFileSync(dir + '/worker-secrets.json', JSON.stringify({
  OWNER_PASSWORD: randomBytes(24).toString('hex'),
  WORKSPACE_KEY: randomBytes(32).toString('base64')
}), { flag: 'wx', mode: 0o600 })
NODE
```

### Deploy to the selected account

1. Copy the intended account ID from Cloudflare. In **My Profile → API Tokens**, [create a custom user token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/). Choose only **Account → Workers Scripts → Edit**. Under **Account Resources**, include only that account. Set a short expiration and check the summary.
2. **This token can edit every Worker in that account.** Use a separate account if you need isolation. Keep the token out of Git, shell history, Worker secrets and agent settings.
3. Define this function in Bash. It prompts for the account ID and hides the token as you type. The exported values stay in the deployment subshell and its child processes. Review the Worker name in `wrangler.local.text.jsonc` before calling it.

```bash
deploy_postdesk_text() (
  set +x
  set -e
  read -r -p 'Cloudflare account ID: ' CLOUDFLARE_ACCOUNT_ID
  read -r -s -p 'Cloudflare user API token: ' CLOUDFLARE_API_TOKEN
  printf '\n'
  : "${CLOUDFLARE_ACCOUNT_ID:?Missing account ID}" "${CLOUDFLARE_API_TOKEN:?Missing token}"
  export CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_TOKEN
  ./node_modules/.bin/wrangler deploy --config wrangler.local.text.jsonc "$@"
)
```

For the **first deployment only**, run the following command. It uploads both secrets with the Worker. Avoid `npm run deploy` for this path because it targets the original `wrangler.jsonc`.

```bash
deploy_postdesk_text --secrets-file "$HOME/.config/postdesk/worker-secrets.json"
```

Verify the intended Worker and hostname, then revoke the deployment token. Follow steps 5 and 6 of [Secrets and access](#secrets-and-access) before adding real data. Sign in, verify delivery is locked and save a fictional draft. Once you have verified your protected backup, remove the local plaintext secrets file.

### Update the same Worker

Follow the [upgrade checks](upgrade.md#cloudflare-worker), rebuild and merge any upstream configuration changes into your saved local config. Keep the same account, Worker name, bindings and migration history. Preserve any later changes to origins, variables and routes. Use a fresh short-lived token and define the Bash function again if needed. Omit the secrets file to keep existing secrets.

```bash
deploy_postdesk_text
```

Revoke the token and check owner sign-in, anonymous denial and the saved draft. The local config forces API delivery off on each deploy. To resume, review the queue and remove `POSTDESK_PAUSED` from the local config in a subsequent deployment. This restores the saved workspace setting.

## Connect GitHub

Cloudflare's [guided deployment](https://developers.cloudflare.com/workers/platform/deploy-buttons/) creates a copy in your Git account. Pushes to the copy's production branch automatically deploy to your Worker.

1. Open [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/Onyx-Dev-Labs/postdesk) and choose the Cloudflare account that will host Postdesk.
2. Under **Git account**, choose the GitHub user or organization that will own the copy. If it is missing, select **New GitHub connection**. Authorize your GitHub user and check that **Cloudflare Workers and Pages** is installed for the intended owner. These are [separate steps](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/).
3. In GitHub, prefer **Only select repositories**. Keep existing selections intact and limit new access to repositories intended for Cloudflare. If GitHub requires an existing repository and you have none suitable, an empty private repository worked in our test.
4. If you land on **Select a repository**, reopen [the Postdesk deploy button](https://deploy.workers.cloudflare.com/?url=https://github.com/Onyx-Dev-Labs/postdesk). Choose your account under **Connected accounts**. The template form should show `OWNER_PASSWORD` and `WORKSPACE_KEY`. If the account is still missing, check [GitHub's installed apps](https://github.com/settings/installations) and your personal app authorization before expanding repository access.
5. **Check Create private Git repository.** It was unchecked in our test. Pick a project name unused in both GitHub and Cloudflare. Leave **Enable Preview builds** off unless you need them. Review who can push to the production branch.

## Limit the build token

Review **Advanced settings → API token** before submitting the guided form. The [Workers Builds token](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token) deploys code from the connected repository. Check the account, permissions, billing and build settings.

In our GitHub import test the only option was **Create new token**. The generated permissions included storage and route edits beyond this text workspace. We could not select our restricted user token in that form. If the proposed grant is too broad, stop before submitting and [deploy with Wrangler](#deploy-with-wrangler). The direct deployment test does not establish the permissions needed for Git builds.

For an existing installation, inspect **My Profile → API Tokens** and the Worker's **Settings → Build**. Before revoking a build token, verify a replacement deployment and check whether other builds depend on it.

## Secrets and access

1. Generate a unique random owner password of at least 20 characters in a password manager. Store it as the Worker secret `OWNER_PASSWORD`.
2. For a **fresh workspace only**, generate 32 random bytes encoded as standard base64 (44 characters including the final padding character). Store the value as the Worker secret `WORKSPACE_KEY` and keep a separate protected backup. For example, on macOS, `openssl rand -base64 32 | tr -d '\n' | pbcopy` places a new key on the clipboard. Save it immediately and clear the clipboard. Changing or losing this key prevents the workspace from opening.
3. **Guided setup only.** Cloudflare should prompt for both secrets from `.dev.vars.example`. If omitted, set them through the Worker dashboard under **Settings → Variables and Secrets** before signing in. Missing or invalid settings fail closed. Keep secret values out of Wrangler config, frontend build variables and Git. Never use a shared example key.
4. **Guided setup only.** Confirm the build command is `npm run build` and the deploy command is `npm run deploy`. Select **Deploy** once. When the build finishes, verify that GitHub marks the copy **Private** and that the name in its `wrangler.jsonc` matches the new Worker. If you want GitHub Actions, check for `.github/workflows/ci.yml`. Our generated copy omitted it even though Cloudflare built and deployed the app.
5. **A private GitHub repository does not restrict visits to the Worker.** The first HTTPS workers.dev hostname is pinned on first use. Without a custom domain, protect that hostname using Cloudflare Access. On a custom domain, bind the hostname to the Worker, set `PUBLIC_ORIGIN` to its exact HTTPS origin without a trailing slash, and turn off workers.dev and preview URLs. Keep custom bindings and variables consistent on subsequent deploys. The Worker rejects other origins once configured.
6. Before adding real data, [configure Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) for the entire hostname, limited to the owner with MFA at the identity provider. Protect `/v2/*` separately with a Service Auth policy for authorized writers. Require both the Access service token and the Postdesk bearer token. Verify an unauthenticated request is denied and a writer cannot reach owner routes. Keep OAuth callbacks on the owner's protected hostname. Never bypass Access for the agent API.

### Optional Access owner session

By default the owner still signs in to Postdesk with `OWNER_PASSWORD` after Cloudflare Access. To land in the workspace after the Access sign-in, set these Worker variables together. Leave them unset on local Node and on Workers that are not behind Access.

| Variable                 | Purpose                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------- |
| `CF_ACCESS_TEAM_DOMAIN`  | Access team host, for example `your-team.cloudflareaccess.com`.                        |
| `CF_ACCESS_AUD`          | Application Audience (AUD) tag of the **owner** Access app, not the `/v2/*` agent app. |
| `CF_ACCESS_OWNER_EMAILS` | Comma-separated owner emails allowed to open the workspace.                            |

Postdesk then reads `Cf-Access-Jwt-Assertion`, or the `CF_Authorization` cookie if that header is absent, and [verifies the JWT](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) against the team's JWKS certificates. Signature, issuer, audience and expiry must match, and the email must be on the owner list. A service-token identity never becomes the owner. The owner password remains available as a fallback. Incomplete Access settings fail closed.

Use an identity provider such as Google or GitHub, with MFA, rather than a one-time PIN for daily owner sign-in. Set the Access application and policy session duration longer than the default 24 hours if you want fewer Access prompts; Postdesk owner sessions still last 12 hours and refresh automatically while a valid Access JWT is present. **Sign out** clears the Postdesk session and sends the browser to `/cdn-cgi/access/logout` so Access does not immediately sign you back in.

Keep `OWNER_PASSWORD` even after enabling this path. Writer `/v2` authentication is unchanged.

## Connect and test

Sign in and add profiles under **Accounts**. Register the exact OAuth callback shown for each provider, including `/oauth/x/callback` or `/oauth/linkedin/callback`. Configure X in Workspace settings or use the `X_CLIENT_ID` and `X_CLIENT_SECRET` Worker secrets. For LinkedIn use **Workspace settings → LinkedIn setup** or configure `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` as Worker secrets. See [provider setup](providers.md). Use `WORKSPACE_TIMEZONE` to change the default America/Chicago calendar. Reply and quote flags default off.

Create a separate [writer key](agents.md) for each agent. From its always-on host, use the HTTPS REST API or the local stdio MCP bridge pointed at the same HTTPS origin. Submit a draft, confirm the destination and verify cross-account denial. API delivery starts paused. A planned date never grants approval. Owner approval queues the post. You can also [enable automatic X publishing](agents.md#automatic-x-publishing) for one key and profile at a time. Check **Queue** and **Posted** for final status.

Set `POSTDESK_PAUSED` to `true` to force delivery off. Remove it to restore the saved workspace setting. Reconcile pending schedules first. Never run local and hosted publishing against the same queue. If a send was interrupted, check the provider before retrying. An alarm may run more than once, so Postdesk claims scheduled work before calling a provider, records each receipt, and flags interrupted sends for review. There is no exactly-once guarantee across a social provider and the database.

Use [Plan](calendar.md) to set recurring times. [Analyze](analytics.md) reads saved metrics. Optional X imports have a separate daily budget and schedule. A delivery pause leaves analytics active. To stop those reads, disable the schedule and set the analytics budget to zero.

## Enable media

For small uploads, use [SQLite media](free-media.md). The separate processor deployment below needs Workers Paid, a private R2 bucket, Docker with Linux amd64 build support and Cloudflare Containers. Review [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/) and [container charges](https://developers.cloudflare.com/containers/pricing/) first. Usage can exceed the base plan. Postdesk addresses a single processor by name and requests shutdown after 60 seconds of inactivity. It processes Sharp and FFmpeg requests without workspace secrets or outbound Internet access.

1. Use Node.js 22.19 or later, run `npm ci` and `npm run build`. Verify your selected account with `npx wrangler whoami`. Select the intended account privately using the Cloudflare CLI. Never commit an account ID.
2. Create a dedicated private bucket. Configure its name in a private copy of `wrangler.media.jsonc` and match the Worker name used at setup. Keep the same database class, binding and migration history. A fresh deployment uses both migrations. For an existing deployment, ensure no automatic text-only builds can overwrite the upgraded Worker. Use the media configuration consistently thereafter.
3. Verify the Docker build and bindings with `npm run deploy:media -- --dry-run` for the checked-in configuration. For a private configuration in the project root use `npx wrangler deploy -c .wrangler-private.jsonc --dry-run`. These commands build locally. Review the output before deploying.
4. Deploy using `npm run deploy:media` or the equivalent private config command without the dry-run flag. Set the required Worker secrets on the correct deployment. Keep the bucket private. The only public entry point is the Worker. The processor receives attachment bytes only. Test with a sample image and a small H.264 MP4 before moving real content.

## Recovery and operations

Monitor errors, storage and usage with sensitive request logging disabled. Check the queue after deployments. Back up the workspace key separately. SQLite-backed Durable Objects support [point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). Restoring SQL does not restore deleted R2 objects. Keep an independent protected media backup. A restore may bring back old grants and schedules. Pause publishing, reconcile provider receipts, review all keys and verify media before resuming.

To roll back a code change, force delivery off and restore a compatible Worker version. Preserve the database namespace, bucket and secrets. Reverting code cannot recall a public post or reverse usage charges. For isolated testing, `npm run test:cloud` runs workerd locally with temporary data and simulated social endpoints.

### Optional website analytics

Analyze shows a Website tab only when the Worker has a private Cloudflare service binding named `WEBSITE_REPORTS`. Supply a Worker you control with a named reporting entrypoint. Leave the binding absent to disable this feature. The default deployment makes no requests to a marketing site.

The owner-only endpoint `GET /api/website-analytics?days=30` calls the binding at `GET https://reports.internal/report?days=30` without forwarding credentials. Implement 7, 30 and 90 day ranges. Return only aggregate JSON with `totals`, `converted` (distinct visitors with a current vote cast in the period) and a nonempty chronological `series` of UTC daily rows. Each row has `day` (YYYY-MM-DD), `active` (running vote count), `upvotes` (new votes still active), `visitors` (unique browsers) and `conversionRate` (percentage or null when there are no measured visitors). Totals use the same metrics across the whole period, deduplicating visitors and using today's active count. Keep visitor identifiers and individual votes out of the response.

To show link and video activity, include all five optional integer counters in `totals` and each daily row. Use `null` in daily rows before measurement began. Older reports without these fields still show visits and votes.

| Counter        | Meaning                                                                 |
| -------------- | ----------------------------------------------------------------------- |
| `githubClicks` | Click on a link to the project on GitHub                                |
| `deployClicks` | Click on Deploy to Cloudflare. Installation success is unknown.         |
| `tourStarts`   | Walkthrough playback started                                            |
| `tourHalf`     | At least half the video played, excluding skipped and repeated segments |
| `tourEnds`     | Playback reached the end after at least 95% played                      |

The Postdesk site attempts each counter once per tab using session storage. It skips these events when Do Not Track or Global Privacy Control is on, cookies are disabled or tab storage is unavailable. Each request carries one event name without cookies, referrers or identifiers. Only daily totals are retained for 90 days. Multiple tabs can contribute multiple events, so these counts cannot establish unique conversions or attribute actions to individual visitors.
