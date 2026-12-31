import React, { useState } from 'react'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { acct, Avatar, Modal, Reference, api } from './kit'
import { intent } from './Handoff'

export function ReplySend({ state, d, close, reload, notify }) {
  const t = d.targets[0],
    a = acct(state, t.accountId)
  const [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [handoff, setHandoff] = useState(null)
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
      const next = await api('/api/reply-handoff', {
        id: result.draft.id,
        version: result.draft.version,
      })
      await reload()
      setHandoff(next)
    } catch (e) {
      fail(e.message)
      await reload()
    } finally {
      wait(false)
    }
  }
  function openX() {
    const tab = window.open(intent(t), '_blank', 'noopener')
    if (!tab) fail('Allow pop-ups for Postdesk, then open X again.')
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
        {handoff ? (
          <>
            <p>X will post as whichever account you're signed into on X. Make sure it's {a.handle}.</p>
            <Reference t={t} draftId={d.id} state={state} />
            <div className="manualpost">
              <b>Your reply</b>
              <div className="copy">{t.posts[0].text}</div>
            </div>
            {error && (
              <div className="red note" role="alert">
                {error}
              </div>
            )}
            <button className="btn primary full" onClick={openX}>
              Open X
              <ArrowUpRight size={16} />
            </button>
          </>
        ) : (
          <>
            <div className="advice">
              <b>Publish with this account’s saved connection</b>
              <p>
                Postdesk will try the X API as <strong>{a.handle}</strong>. If X accepts the reply, it is
                marked posted. If X blocks it, you can finish it on X.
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
              <LockKeyhole size={14} /> Timeouts and unclear failures stay unconfirmed. Postdesk will not
              open X or retry automatically.
            </p>
            <button className="btn primary full" onClick={send} disabled={busy || state.paused}>
              {busy ? 'Sending…' : 'Send as ' + a.handle}
              <ArrowUpRight size={16} />
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
