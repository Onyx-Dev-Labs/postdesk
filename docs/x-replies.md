# X replies

The owner can review a reply and choose **Send as @handle**. Postdesk tries that account’s saved X connection first. A separate paid reply check is not required for this owner action. Agent publishing permissions are unchanged.

If X accepts the reply, Postdesk marks it posted. If X times out, returns a network error, or the result is unclear, Postdesk stops. It does not open the browser or retry.

If X refuses the reply with the self-serve restriction, Postdesk keeps the draft and asks you to finish it on X. Self-serve API replies are allowed when the original author mentioned or quoted the replying account, and for replies to the account’s own posts.

## Finish a blocked reply

1. Check the line: **X will post as whichever account you're signed into on X. Make sure it's @handle.**
2. Choose **Open X**. Postdesk opens X’s reply composer with the text and reply target filled in.
3. Click **Reply** on X yourself. Opening X does not mark the draft posted.
4. Back in Postdesk, choose **It posted** or **It didn't post**. The reply URL is optional.

Drafts already waiting in **Finish on X** use the same two buttons. Nothing is marked posted until you choose **It posted**.

The documented composer link is `https://x.com/intent/tweet?in_reply_to=<status id>&text=<encoded text>`.

## Rollback

This flow still uses the `replying` draft status. The unused `extensionTokens` table stays in place so no destructive migration is required. Returning the Worker to a version that does not understand `replying` leaves posted replies intact, but a draft still waiting on X cannot be finished there. Choose **It posted** or **It didn't post** before rolling back.

## Local demo

```sh
npm ci
npm run build
npm run demo
```

Open [127.0.0.1:4317](http://127.0.0.1:4317).

- **Thanks for the pit tip** is a mention reply. **Send as @bbqpitmap** simulates a successful API publish.
- **Reply about weekend hours** is not a mention or quote. The simulated API blocks it. Postdesk then offers **Open X**, **It posted**, and **It didn't post**.

The demo API never publishes a real post. **Open X** goes to X’s own site.
