import assert from 'node:assert/strict'
import test from 'node:test'
import { Store } from '../server/store.mjs'
import { prepareReplyHandoff, sendOwnerReply } from '../server/reply-send.mjs'

function setup(t, live = true) {
  const store = new Store({ live })
  t.after(() => store.db.close())
  const id = store.connect(
    'x',
    { id: '300', name: 'Pit', handle: '@bbqpitmap' },
    { accessToken: 'token', expiresAt: Date.now() + 3600000 },
  )
  return { store, id }
}

test('owner reply send marks a definite API success as posted', async (t) => {
  const { store, id } = setup(t)
  const draft = store.create({
    targets: [{ accountId: id, replyTo: '55', posts: [{ text: 'Thanks for the mention.' }] }],
  })
  const result = await sendOwnerReply(
    store,
    {
      publish: async (payload) => {
        assert.equal(payload.replyTo, '55')
        assert.equal(payload.identity.handle, '@bbqpitmap')
        return { id: '88', url: 'https://x.com/i/status/88' }
      },
    },
    { id: draft.id, version: draft.version },
    false,
  )
  assert.equal(result.restricted, false)
  assert.equal(result.draft.status, 'posted')
  assert.equal(result.draft.receipts[0].id, '88')
})

test('only a definite reply restriction returns the draft for browser handoff', async (t) => {
  const { store, id } = setup(t)
  const draft = store.create({
    targets: [{ accountId: id, replyTo: '55', posts: [{ text: 'Hello there.' }] }],
  })
  const restricted = await sendOwnerReply(
    store,
    {
      publish: async () => {
        throw Object.assign(new Error('blocked'), { replyRestricted: true, uncertain: false })
      },
    },
    { id: draft.id, version: draft.version },
    false,
  )
  assert.equal(restricted.restricted, true)
  assert.equal(restricted.draft.status, 'draft')
  const waiting = prepareReplyHandoff(store, {
    id: restricted.draft.id,
    version: restricted.draft.version,
  })
  assert.equal(waiting.status, 'replying')
  const posted = store.change(waiting.id, waiting.version, 'confirm', '')
  assert.equal(posted.status, 'posted')
  assert.equal(posted.receipts[0].url, '')
  const timeout = store.create({
    targets: [{ accountId: id, replyTo: '56', posts: [{ text: 'Second reply.' }] }],
  })
  await assert.rejects(
    sendOwnerReply(
      store,
      {
        publish: async () => {
          throw Object.assign(new Error('timeout'), { uncertain: true })
        },
      },
      { id: timeout.id, version: timeout.version },
      false,
    ),
    /unconfirmed/,
  )
  assert.equal(store.draft(timeout.id).status, 'uncertain')
})

test('a reply already waiting on X can be confirmed or returned to draft', async (t) => {
  const { store, id } = setup(t)
  const draft = store.create({
    targets: [{ accountId: id, replyTo: '55', posts: [{ text: 'Browser reply.' }] }],
  })
  const waiting = prepareReplyHandoff(store, { id: draft.id, version: draft.version })
  assert.equal(waiting.status, 'replying')
  const posted = store.change(waiting.id, waiting.version, 'confirm', 'https://x.com/bbqpitmap/status/77')
  assert.equal(posted.status, 'posted')
  assert.equal(posted.receipts[0].id, '77')
  const again = store.create({
    targets: [{ accountId: id, replyTo: '57', posts: [{ text: 'Keep this draft.' }] }],
  })
  const pending = prepareReplyHandoff(store, { id: again.id, version: again.version })
  const resumed = store.change(pending.id, pending.version, 'resume')
  assert.equal(resumed.status, 'draft')
  assert.equal(store.get('SELECT 1 FROM extensionTokens LIMIT 1'), undefined)
})

test('demo mention replies succeed and unmentioned replies stay restricted', async (t) => {
  const { store, id } = setup(t, false)
  const mention = store.create({
    targets: [
      {
        accountId: id,
        replyTo: '55',
        replyPreview: { id: '55', handle: '@guest', name: 'Guest', text: 'Thanks @bbqpitmap' },
        posts: [{ text: 'Glad it helped.' }],
      },
    ],
  })
  const accepted = await sendOwnerReply(store, {}, { id: mention.id, version: mention.version }, false)
  assert.equal(accepted.restricted, false)
  assert.equal(accepted.draft.status, 'posted')
  const blocked = store.create({
    targets: [
      {
        accountId: id,
        replyTo: '56',
        replyPreview: { id: '56', handle: '@guest', name: 'Guest', text: 'Any good barbecue nearby?' },
        posts: [{ text: 'Try the river trailer.' }],
      },
    ],
  })
  const restricted = await sendOwnerReply(store, {}, { id: blocked.id, version: blocked.version }, false)
  assert.equal(restricted.restricted, true)
  assert.equal(restricted.draft.status, 'draft')
})
