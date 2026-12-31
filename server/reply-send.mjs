import { check } from './core.mjs'

const now = () => new Date().toISOString()

function replyDraft(store, id, version, states) {
  const d = store.current(id, version, states)
  check(d.targets.length === 1, 'Choose a single X reply.')
  const target = d.targets[0]
  const account = store.account(target.accountId)
  check(account.platform === 'x' && target.replyTo, 'Choose an X reply.')
  check(account.method !== 'browser', 'Browser profiles finish replies on X.')
  check(target.posts.length === 1, 'Send one reply at a time.')
  return { d, target, account }
}

function demoEligible(account, target) {
  const preview = target.replyPreview
  const handle = account.handle.toLowerCase()
  if (preview?.handle?.toLowerCase() === handle) return true
  return !!preview?.text?.toLowerCase().includes(handle)
}

function markPosted(store, d, account, result, method) {
  const timestamp = now()
  const receipt = {
    method,
    accountId: account.id,
    index: 0,
    id: String(result.id),
    url: result.url,
    at: timestamp,
  }
  store.run(
    "UPDATE drafts SET status='posted',postedAt=?,updatedAt=?,receipts=?,error=NULL,version=version+1 WHERE id=?",
    timestamp,
    timestamp,
    JSON.stringify([receipt]),
    d.id,
  )
  return store.event(store.draft(d.id), method === 'api' ? 'posted' : 'reply observed on X')
}

export async function sendOwnerReply(store, providers, { id, version }, paused) {
  check(!paused, 'Publishing paused by the operator', 409)
  const { d, target, account } = replyDraft(store, id, version, ['draft'])
  const replies = store.replies
  store.replies = true
  try {
    store.validate({ title: d.title, tags: d.tags, targets: d.targets, planAt: d.planAt }, null, 'api')
  } finally {
    store.replies = replies
  }
  const claimed = store.run(
    "UPDATE drafts SET status='sending',updatedAt=?,version=version+1,error=NULL WHERE id=? AND version=? AND status='draft'",
    now(),
    id,
    version,
  )
  check(claimed.changes === 1, 'Draft changed. Reload to review the latest version.', 409)
  const sending = store.draft(id)
  try {
    let result
    if (!store.live) {
      if (!demoEligible(account, target)) {
        store.run("UPDATE drafts SET status='draft',updatedAt=?,version=version+1 WHERE id=?", now(), id)
        return { restricted: true, draft: store.event(store.draft(id), 'X reply restriction (demo)') }
      }
      result = {
        id: 'sim-reply-' + id,
        url: 'https://x.com/' + account.handle.slice(1) + '/status/9' + String(id).padStart(8, '0'),
      }
    } else {
      const row = store.get('SELECT * FROM accounts WHERE id=?', account.id)
      const tokens = await store.tokensFor(row, providers)
      const images =
        target.posts[0].mediaIds.length > 4
          ? target.posts[0].mediaIds.map((mediaId) => ({ load: () => store.image(mediaId) }))
          : await Promise.all(target.posts[0].mediaIds.map((mediaId) => store.image(mediaId)))
      result = await providers.publish({
        platform: 'x',
        identity: { id: row.remote, name: row.name, handle: row.handle },
        tokens,
        images,
        text: target.posts[0].text,
        replyTo: target.replyTo,
        madeWithAi: target.madeWithAi,
        paidPartnership: target.paidPartnership,
      })
    }
    check(result?.id, 'No receipt from provider')
    return {
      restricted: false,
      draft: markPosted(store, sending, account, result, store.live ? 'api' : 'demo'),
    }
  } catch (err) {
    if (err.replyRestricted === true && err.uncertain === false) {
      store.run(
        "UPDATE drafts SET status='draft',updatedAt=?,version=version+1,error=NULL WHERE id=?",
        now(),
        id,
      )
      return { restricted: true, draft: store.event(store.draft(id), 'X reply restriction') }
    }
    const uncertain = err.uncertain !== false
    store.run(
      'UPDATE drafts SET status=?,version=version+1,error=?,updatedAt=? WHERE id=?',
      uncertain ? 'uncertain' : 'failed',
      uncertain
        ? 'Delivery unconfirmed. Check the destination manually.'
        : err.message || 'Delivery stopped. Check account authorization and access.',
      now(),
      id,
    )
    store.event(store.draft(id), uncertain ? 'uncertain' : 'failed')
    throw Object.assign(new Error(store.draft(id).error), {
      status: uncertain ? 409 : 422,
      uncertain,
    })
  }
}

export function prepareReplyHandoff(store, { id, version }) {
  const { d } = replyDraft(store, id, version, ['draft', 'replying'])
  if (d.status === 'replying') return d
  store.run("UPDATE drafts SET status='replying',updatedAt=?,version=version+1 WHERE id=?", now(), id)
  return store.event(store.draft(id), 'waiting for X reply')
}
