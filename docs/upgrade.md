# Upgrade Postdesk

Choose a [published release](https://github.com/Onyx-Dev-Labs/postdesk/releases) and read the [changelog](../CHANGELOG.md) from your running version through the target. Check for storage changes, new environment variables and provider permissions. A beta can change the data format.

## Before any upgrade

1. Record the current commit or Worker version, the selected deployment configuration and the status of pending deliveries. Keep these records private.
2. Pause API delivery in **Workspace settings → API delivery**. Let in-flight sends finish. Stop agent submissions and manual posts during the change. If the setting is locked, review the deployment override before continuing.
3. Review scheduled analytics, credit checks and [webhook deliveries](webhooks.md#setup) separately. A publishing pause still allows other outbound requests. Let pending webhook deliveries finish before switching them off, since doing so clears the queue and counters.
4. Preserve backups and the original encryption key in protected storage. Rehearse recovery in isolation with outbound traffic blocked. **Never run two publishers against the same queue.**

## Local Node.js workspace

Stop the server. Follow the [backup guide](operations.md#backups) for the complete active data directory, including SQLite sidecar files if present. Preserve any external key and password files and the private environment settings. Verify that the backup opens with the original key in an isolated copy.

For an unmodified checkout of the upstream repository, confirm `git status --short` is empty and `origin` points to the expected project. Preserve any customizations before switching versions. Run these commands in a POSIX shell from the original project directory. Replace the example tag with the chosen release. Stop if a command fails.

```sh
release=v0.4.0-beta.2
git rev-parse HEAD
git fetch origin tag "$release"
git switch --detach "refs/tags/$release"
npm ci
npm run build
POSTDESK_PAUSED=true npm start
```

The last command starts the server with API delivery locked off. Use the same working directory, environment, data path and service identity as before. For a managed service, apply the pause through its existing configuration and start only that service. If an existing workspace unexpectedly asks to create an owner, stop and verify the data path before proceeding.

## Cloudflare Worker

1. Record the existing Worker name, version, routes, Access rules, secrets inventory, bindings, Durable Object namespace and migration history. Confirm your [recovery options](cloudflare.md#recovery-and-operations) and protect media separately if stored in R2. Use the same `WORKSPACE_KEY`.
2. Update the repository that deploys your existing Worker. Review a copy of the selected release against your deployment branch. Preserve your private configuration, including the project name, `PUBLIC_ORIGIN`, media settings and migration history. Keep secret values outside Git. **The Deploy to Cloudflare button creates a new installation.**
3. Set `POSTDESK_PAUSED` to `"true"` in the deployment configuration. Build and test the proposed update with `npm ci`, `npm run build`, `npm run test:cloud` and `npm run test:install` before deploying. The install test covers the standard text configuration. Check any custom media or service bindings separately. Optional [Access owner-session variables](cloudflare.md#optional-access-owner-session) stay unset unless you want Access to open the workspace without the owner password.
4. Deploy once through the existing build pipeline or the matching [Wrangler configuration](cloudflare.md#update-the-same-worker). A push to the connected production branch can deploy immediately. Confirm the destination account and Worker name first. A [SQLite media](free-media.md) setup needs its media flag. A processor deployment needs its original media configuration and bindings.

## Verify before resuming

- Confirm anonymous requests cannot read workspace data. Sign in as the owner and verify profile identities, agent grants, draft counts, media previews, queued times and delivery receipts.
- Create a private test draft, reload and check that it remains unapproved. Avoid publishing a test post or refreshing paid reports.
- Reconcile interrupted jobs with each provider. Inspect the queue for missed or imminent deliveries and cancel anything that should stay on hold. Never retry an uncertain delivery without checking the destination.
- Review the saved delivery setting before removing the temporary override. Removing it can restore an enabled setting. Restart or redeploy with the intended configuration. If you paused delivery in the app, its enable control requires an empty queue. Record and cancel outstanding schedules and linked follow-ups, then reapprove only the intended posts after enabling delivery. Re-enable only the writers and services you still want.

## Roll back

Keep delivery paused and preserve the new state before attempting recovery. If the old version supports the current data format, switch the local checkout back to the recorded commit and repeat the install and build steps. For a Worker, review [Cloudflare rollback restrictions](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) and confirm the chosen version will keep delivery paused. Durable Object migrations can prevent rollback.

Changing code does not rewind stored data. If formats are incompatible, recover a matching backup in isolation and reconcile newer drafts, revoked grants, media and provider receipts before cutover. X replies can leave a draft in `replying` until the owner chooses **It posted** or **It didn't post**. Finish those drafts before rolling back to a version that does not understand that status. The unused `extensionTokens` table is left in place. A restored copy can contain stale tokens and already-sent jobs. Repeat the verification checklist before resuming. An upgrade or rollback cannot recall a published post.
