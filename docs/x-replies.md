# X replies

The owner can review a reply and choose **Send as @handle**. Postdesk tries that account’s saved X connection first. A separate paid reply check is not required for this owner action. Agent publishing permissions are unchanged.

If X accepts the reply, Postdesk marks it posted. If X times out, returns a network error, or the result is unclear, Postdesk stops. It does not open the browser or retry.

If X refuses the reply with the self-serve restriction, Postdesk can hand the same draft to the Chrome extension. Self-serve API replies are allowed when the original author mentioned or quoted the replying account, and for replies to the account’s own posts.

## Install the extension

1. Build Postdesk, then download `postdesk-x-reply.zip` from **Workspace settings → General**, or use the zip from this change’s artifacts.
2. Unzip it and open `chrome://extensions`.
3. Enable **Developer mode**, choose **Load unpacked**, and select the unzipped folder.
4. Open Postdesk in the same browser. Pairing happens automatically on localhost and `https://app.postdesk.fyi`.
5. For another self-hosted origin, open the extension popup on that Postdesk tab and choose **Pair this Postdesk tab**. Approve the origin permission, then reload the tab. The extension remembers that origin for later visits.

The extension stores a scoped pairing token. It does not read X cookies or session tokens. It can read the visible active account, open an official prefilled reply intent, and observe a published reply. It does not switch accounts, click X controls, or submit the reply.

On `https://app.postdesk.fyi`, Cloudflare Access must already have a signed-in owner session in that browser. Pairing uses the Postdesk owner session created after Access sign-in. If a direct extension request is redirected to the Access login page, the extension retries through the open Postdesk tab so the Access cookie is sent. Keep that tab open while finishing a blocked reply.

## Rollback

This change adds an `extensionTokens` table and a `replying` draft status. Returning the Worker to `074a6ee` leaves posted replies and ordinary drafts intact. A reply still in `replying` cannot be finished or returned to drafts on that older version. Return those drafts, or redeploy this version, before rolling back.

## Finish a blocked reply

1. If the wrong account is active, switch with X’s account switcher. The reply stays closed until the chosen account is visible.
2. If the active account cannot be determined, the extension does not open the reply.
3. When the correct account is active, Postdesk opens the original post, waits for the conversation to load, then opens X with the reply text filled in.
4. Click **Reply** on X yourself. Opening the composer does not mark the draft as posted. The composer may hide the account switcher. If the active account changes, switch back before posting.
5. If you cancel or X returns to the conversation, the extension keeps watching and does not reopen the composer. Use **Open reply composer** only if you want to open it again.
6. After the reply appears in the conversation, a confirmation toast, or the reply’s own page, the extension marks it posted in Postdesk. Pre-existing posts are ignored. If detection cannot confirm the reply, choose **Confirm manually** and paste the reply URL, or paste it in Postdesk. **Return to draft** keeps the draft if you cancel.

Without the extension, a blocked API reply falls back to **Reply on X**. That older path still moves the reply to Posted as unverified when the composer opens.

## Local demo

```sh
npm ci
npm run build
npm run demo
```

Open [127.0.0.1:4317](http://127.0.0.1:4317), install the unpacked extension, and reload Postdesk.

- **Thanks for the pit tip** is a mention reply. **Send as @bbqpitmap** simulates a successful API publish.
- **Reply about weekend hours** is not a mention or quote. The simulated API blocks it. The extension opens the local simulated X site, which starts on `@otherpit`. Switch to `@bbqpitmap`, wait for the prefilled composer, then click **Reply**. The simulation returns to the conversation and shows a toast, matching the usual X flow.

The demo never contacts X and never publishes a real post.
