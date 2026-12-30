import React, { useState } from 'react'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { acct, Avatar, Modal, Reference, api } from './kit'
import { extensionState, pairExtension, startExtensionHandoff } from './extension.mjs'

export function ReplySend({ state, d, close, reload, notify, fallback }) {
  const t = d.targets[0],
    a = acct(state, t.accountId)
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  async function send() {
    if (busy) return
    wait(true)
    fail('')
    try {
      const result = await api('/api/reply-send', { id: d.id, version: d.version })
      await reload()
      if (!result.restricted) {
        notify(state.live ? 'Published as ' + a.handle : 'Simulated reply as ' + a.handle)
        close()
        return
      }
      if (extensionState().ready) {
        if (!extensionState().paired) await pairExtension(api)
        const job = await api('/api/extension/prepare', {
          id: result.draft.id,
          version: result.draft.version,
        })
        startExtensionHandoff(job)
        await reload()
        notify('X blocked the API reply. Finish it as ' + a.handle + ' in the browser.')
        close()
        return
      }
      if (!state.live) {
        fail(
          'X blocked this reply. Install the Postdesk extension to finish it in the simulated browser.',
        )
        return
      }
      close()
      fallback()
    } catch (e) {
      fail(e.message)
      await reload()
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={'Send reply as ' + a.handle} close={() => !busy && close()} wide>
      <div className="handoff">
        <div className="recipient">
          <Avatar a={a} badge size={40} />
          <div className="grow">
            <strong>{a.name}</strong>
            <small>{a.handle}</small>
          </div>
        </div>
        <div className="advice">
          <b>Publish with this account’s saved connection</b>
          <p>
            Postdesk will try the X API as <strong>{a.handle}</strong>. If X accepts the reply, it is
            marked posted. If X blocks it because of the reply restriction, you can finish it in the
            browser as the same account.
          </p>
        </div>
        <Reference t={t} draftId={d.id} state={state} />
        <div className="manualpost">
          <b>Your reply</b>
          <div className="copy">{t.posts[0].text}</div>
        </div>
        {state.paused && (
          <div className="note warn">
            Delivery is paused. Open Workspace settings → API delivery first.
          </div>
        )}
        {error && (
          <div className="red note" role="alert">
            {error}
          </div>
        )}
        <p className="fineprint">
          <LockKeyhole size={14} /> Timeouts and unclear failures stay unconfirmed. Postdesk will not open
          X or retry automatically.
        </p>
        <button className="btn primary full" onClick={send} disabled={busy || state.paused}>
          {busy ? 'Sending…' : 'Send as ' + a.handle}
          <ArrowUpRight size={16} />
        </button>
      </div>
    </Modal>
  )
}
