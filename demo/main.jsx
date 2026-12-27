import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '../client/style.css'
import {
  ArrowUpRight,
  Bot,
  CircleHelp,
  PanelLeftOpen,
  RotateCcw,
  Check,
  CalendarDays,
  ChartNoAxesColumn,
  SquarePen,
  Layers,
} from 'lucide-react'
import { acct, Avatar, icon, Modal, parts, tabOf, fmt } from '../client/kit'
import { Editor } from '../client/Editor'
import { Sidebar } from '../client/Sidebar'
import Calendar from '../client/Calendar'
import { Summary } from '../client/PlanDialog'
import { PostingTimes } from '../client/PostingTimes'
import { DateTime } from 'luxon'
import parseTweet from 'twitter-text/dist/esm/parseTweet'
import { localFormat, localMinute, postingTimes, reservations } from '../server/calendar.mjs'
import { create, edit, purge, simulateDue, snapshot, subscribe, target } from './workspace.mjs'
import Reports from './reports'
import './style.css'

const narrow = () => innerWidth <= 780
const reload = async () => {}
const now = () => new Date().toISOString()
const titles = {
  settings: 'Demo settings',
  help: 'Explore Postdesk',
  reset: 'Reset this demo?',
  agents: 'Agent drafts',
  accounts: 'Sample accounts',
  scope: 'Switch account',
  destinations: 'Choose destinations',
  media: 'Sample image',
  review: 'Review sample post',
  schedule: 'Schedule in the demo',
  comments: 'Draft comments',
  history: 'Activity',
  slots: 'Posting times',
  tags: 'Edit tags',
  remove: 'Remove thread post?',
  trash: 'Move draft to Trash?',
  purge: 'Delete this demo draft?',
}
const agents = [
  {
    name: 'Grokbot',
    ids: [1, 4],
    title: 'Build a shared trip',
    text: 'Planning a weekend with friends? Start a shared map in Paperplane. Everyone can save a stop, even before you pick a date.',
  },
  {
    name: 'Scout',
    ids: [2],
    title: 'A little breathing room',
    text: 'Back-to-back meetings don’t leave much time for notes. Sundial can now reserve ten minutes after every call.',
  },
]
function Review({ state, d, schedule, apply }) {
  const first = acct(state, d.targets[0].accountId)
  const ids = d.targets.map((t) => t.accountId)
  const busy = reservations(
    state.drafts.filter((row) => row.id !== d.id),
    ids,
  )
  const today = DateTime.local()
  const next = Array.from(postingTimes(first.weeklySlots, today, 15)).find((dt) => !busy(dt))
  const [when, set] = useState(() =>
    (d.planAt && Date.parse(d.planAt) > Date.now()
      ? DateTime.fromISO(d.planAt)
      : next || today.plus({ hours: 1 })
    ).toFormat(localFormat),
  )
  const time = localMinute(when, state.zone)
  let error = ''
  for (const t of d.targets) {
    const account = acct(state, t.accountId)
    if (t.posts.some((p) => !p.text.trim() && !p.mediaIds.length && !t.poll))
      error = 'Write something in each post for ' + account.handle + '.'
    if (
      t.posts.some((p) =>
        account.platform === 'x'
          ? t.article
            ? p.text.length > 100000
            : parseTweet(p.text).weightedLength > 280
          : p.text.length > 3000,
      )
    )
      error = 'Shorten the post for ' + account.handle + '.'
    if (t.article && !t.article.title.trim()) error = 'Add an article title.'
  }
  if (schedule) {
    if (!time || time <= today) error = 'Choose a future time.'
    else if (busy(time)) error = 'That time is already taken. Try another minute.'
  }
  return (
    <>
      <p>
        {schedule
          ? 'Moves to Queue, then to Posted if the demo stays open.'
          : 'Moves this draft to Posted in this tab.'}{' '}
        Nothing is sent to X or LinkedIn.
      </p>
      {schedule && (
        <>
          <label>
            Demo time · {state.zone}
            <input type="datetime-local" value={when} onChange={(e) => set(e.target.value)} />
          </label>
          {next && (
            <button className="blue" onClick={() => set(next.toFormat(localFormat))}>
              Next free slot · {next.toFormat('ccc, LLL d, h:mm a')}
            </button>
          )}
        </>
      )}
      <Summary draft={d} state={state} zone={state.zone} />
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      <button
        className="btn primary full"
        disabled={!!error}
        onClick={() =>
          apply(
            schedule
              ? { status: 'scheduled', scheduledAt: time.toUTC().toISO(), planAt: null }
              : { status: 'posted', postedAt: now(), planAt: null },
            schedule ? 'Scheduled in demo' : 'Simulated post',
          )
        }
      >
        {schedule ? 'Schedule demo post' : 'Simulate posting'}
      </button>
    </>
  )
}

function Panel({
  modal,
  state,
  d,
  index,
  close,
  open,
  scope,
  accountId,
  apply,
  notify,
  navigate,
  add,
  change,
  theme,
  setTheme,
}) {
  const { kind, value } = modal
  const [ids, setIds] = useState(() => d?.targets.map((t) => t.accountId) || [])
  const [id, setId] = useState(value || accountId || 1)
  const [text, setText] = useState(kind === 'tags' ? d.tags.join(', ') : '')
  const [error, fail] = useState('')
  const current = d?.targets[index] || d?.targets[0]
  const saveTarget = (posts) =>
    apply(
      { targets: d.targets.map((t) => (t === current ? { ...t, posts } : t)) },
      kind === 'media' ? 'Added sample image' : 'Removed post',
    )
  const primary = (label, onClick, disabled = false) => (
    <button className="btn primary full" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  )
  function body() {
    switch (kind) {
      case 'help':
        return (
          <>
            <p>
              Try a fictional workspace with three X profiles and one LinkedIn profile. No sign-in needed.
              Nothing is sent or saved after a reload.
            </p>
            {[
              [SquarePen, 'Write', 'Edit the draft and compare X and LinkedIn previews.'],
              [Bot, 'Agents', 'Bring a sample agent draft into your inbox.'],
              [CalendarDays, 'Plan', 'Move posts around the calendar or change posting times.'],
              [ChartNoAxesColumn, 'Analyze', 'Explore sample metrics and your simulated activity.'],
            ].map(([Icon, name, hint]) => (
              <button
                key={name}
                className="demoRow"
                onClick={() => {
                  close()
                  name === 'Agents' ? open('agents') : navigate(name)
                }}
              >
                <Icon size={20} />
                <span>
                  <strong>{name}</strong>
                  <small>{hint}</small>
                </span>
              </button>
            ))}
            <a
              className="btn primary full"
              href="https://postdesk.fyi/docs"
              target="_blank"
              rel="noreferrer"
            >
              Self-host Postdesk <ArrowUpRight size={15} />
            </a>
          </>
        )
      case 'settings':
        return (
          <>
            <label>
              Appearance
              <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <p>
              This workspace uses your device time zone ({state.zone}). Changes stay in this tab until you
              refresh or reset.
            </p>
            {primary('Explore Postdesk', () => open('help'))}
            <button className="btn secondary full" onClick={() => open('reset')}>
              Reset demo
            </button>
          </>
        )
      case 'agents':
        return (
          <>
            <p>
              Try receiving a draft. These examples are prewritten. You control which ones reach the demo
              queue.
            </p>
            {agents.map((a) => (
              <section className="demoAgent" key={a.name}>
                <strong>
                  <Bot size={17} /> {a.name}
                </strong>
                <small>Draft only · {a.ids.map((n) => acct(state, n).handle).join(', ')}</small>
                <p>{a.text}</p>
                {primary('Load ' + a.name + ' draft', () =>
                  add({
                    title: a.title,
                    author: a.name,
                    targets: a.ids.map((n) => target(n, a.text)),
                    tags: ['Product'],
                  }),
                )}
              </section>
            ))}
          </>
        )
      case 'scope':
      case 'accounts':
      case 'destinations': {
        const pick = kind === 'destinations'
        return (
          <>
            <p>
              {pick
                ? 'Existing versions keep their edits. New destinations start with the first post. Removing a destination discards its version.'
                : 'Select a sample profile to filter your workspace.'}
            </p>
            {!pick && (
              <button className="demoRow" onClick={() => scope(null)}>
                <Layers size={22} />
                All accounts{!accountId && <Check size={17} />}
              </button>
            )}
            {state.accounts.map((a) => {
              const on = pick ? ids.includes(a.id) : accountId === a.id
              return (
                <button
                  key={a.id}
                  className="demoRow"
                  aria-pressed={on}
                  onClick={() =>
                    pick ? setIds(on ? ids.filter((n) => n !== a.id) : [...ids, a.id]) : scope(a.id)
                  }
                >
                  <Avatar a={a} badge />
                  <span>
                    <strong>{a.name}</strong>
                    <small>{a.platform === 'x' ? a.handle : 'LinkedIn'}</small>
                  </span>
                  {on && <Check size={18} />}
                </button>
              )
            })}
            {pick &&
              primary(
                'Apply destinations',
                () =>
                  apply(
                    {
                      targets: ids.map(
                        (n) =>
                          d.targets.find((t) => t.accountId === n) || target(n, current.posts[0].text),
                      ),
                    },
                    'Updated destinations',
                  ),
                !ids.length,
              )}
          </>
        )
      }
      case 'review':
      case 'schedule':
        return <Review {...{ state, d, apply }} schedule={kind === 'schedule'} />
      case 'slots':
        return (
          <>
            <label>
              Profile
              <select value={id} onChange={(e) => setId(Number(e.target.value))}>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.handle}
                  </option>
                ))}
              </select>
            </label>
            <PostingTimes
              key={id}
              {...{ state, close, notify, reload }}
              account={acct(state, id)}
              run={(fn) =>
                Promise.resolve()
                  .then(fn)
                  .catch((e) => fail(e.message))
              }
            />
            {error && <p role="alert">{error}</p>}
          </>
        )
      case 'comments':
        return (
          <>
            <p>Comments stay in this tab. Agents won’t receive them.</p>
            {d.comments.map((c, i) => (
              <p className="demoComment" key={i}>
                <b>You · {fmt(c.at, state.zone)}</b>
                {c.text}
              </p>
            ))}
            <label>
              Comment
              <textarea
                rows="3"
                maxLength={1000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            {primary(
              'Add comment',
              () =>
                apply({ comments: [...d.comments, { at: now(), text: text.trim() }] }, 'Added comment'),
              !text.trim(),
            )}
          </>
        )
      case 'tags':
        return (
          <>
            <label>
              Tags, separated by commas
              <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} />
            </label>
            {primary('Save tags', () =>
              apply(
                {
                  tags: [
                    ...new Set(
                      text
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    ),
                  ],
                },
                'Updated tags',
              ),
            )}
          </>
        )
      case 'history':
        return (
          <>
            {d.history.map((event, i) => (
              <p key={i}>
                {event.action} · {fmt(event.at, state.zone)}
              </p>
            ))}
            <p>
              Created by {d.author} · {fmt(d.createdAt, state.zone)}
            </p>
          </>
        )
      case 'media':
        return (
          <>
            <p>Try this illustration without uploading a file.</p>
            <img className="demoImage" src="/coast.png" alt={state.media[0].alt} />
            {primary('Attach sample image', () =>
              saveTarget(current.posts.map((p, i) => (i === value ? { ...p, mediaIds: [1] } : p))),
            )}
          </>
        )
      case 'remove':
        return (
          <>
            <p>This removes post {value + 1} from the sample thread.</p>
            {primary('Remove post', () => saveTarget(current.posts.filter((_, i) => i !== value)))}
          </>
        )
      case 'reset':
        return (
          <>
            <p>
              Discard your edits and restore all sample drafts, schedules and preferences in this tab.
            </p>
            {primary('Reset demo', () => location.reload())}
          </>
        )
      case 'trash':
      case 'purge':
        return (
          <>
            <p>This affects only the current demo. Reset to restore the original samples.</p>
            {primary(kind === 'trash' ? 'Move to Trash' : 'Delete permanently', () => change(kind))}
          </>
        )
    }
  }
  return (
    <Modal title={titles[kind]} close={close}>
      {body()}
    </Modal>
  )
}

function Demo() {
  const state = useSyncExternalStore(subscribe, snapshot)
  const [active, activate] = useState(state.drafts[0].id)
  const [index, setIndex] = useState(0),
    [view, setView] = useState('Write'),
    [tab, showTab] = useState('Drafts')
  const [accountId, filter] = useState(null),
    [query, setQuery] = useState(''),
    [modal, setModal] = useState(null)
  const [visible, side] = useState(!narrow()),
    [preview, setPreview] = useState(innerWidth >= 1090),
    [mobile, setMobile] = useState(true)
  const [theme, setTheme] = useState('light'),
    [message, info] = useState('')
  const timer = useRef()
  const notify = (msg) => {
    info(msg)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => info(''), 3000)
  }
  const d = state.drafts.find((row) => row.id === active)
  const close = () => setModal(null)
  const open = (kind, value) => setModal({ kind, value })
  const navigate = (name) => {
    setView(name)
    if (narrow()) side(false)
  }
  const focus = (row, scope = accountId) => {
    activate(row?.id)
    setIndex(Math.max(0, row?.targets.findIndex((t) => t.accountId === scope) ?? 0))
    if (row) showTab(tabOf(row))
    if (row && scope && !row.targets.some((t) => t.accountId === scope)) filter(null)
  }
  const select = (row) => {
    focus(row)
    navigate('Write')
    close()
  }
  const first = (t, id) =>
    snapshot()
      .drafts.filter(
        (row) => tabOf(row) === t && (!id || row.targets.some((item) => item.accountId === id)),
      )
      .sort((a, b) =>
        t === 'Queue'
          ? a.scheduledAt.localeCompare(b.scheduledAt)
          : (b.postedAt || b.updatedAt).localeCompare(a.postedAt || a.updatedAt),
      )[0]
  const setTab = (t) => {
    showTab(t)
    focus(first(t, accountId))
    navigate('Write')
  }
  const scope = (id) => {
    filter(id)
    setQuery('')
    close()
    focus(first(tab, id), id)
    if (narrow()) side(false)
  }
  const add = (data) => {
    setQuery('')
    select(create(data))
  }
  const newDraft = () => add({ targets: [target(accountId || 1, '')] })
  const update = (patch) => edit(d.id, patch)
  const apply = (patch, action) => {
    const row = edit(d.id, patch, action)
    if (patch.status) focus(row)
    else if (patch.targets)
      setIndex(
        Math.max(
          0,
          row.targets.findIndex((t) => t.accountId === d.targets[index]?.accountId),
        ),
      )
    if (accountId && !row.targets.some((t) => t.accountId === accountId)) filter(null)
    close()
    notify(action)
  }
  const change = (kind) => {
    close()
    if (kind === 'purge') {
      purge(d.id)
      setTab('Trash')
      return
    }
    if (kind === 'archive' || kind === 'trash') {
      edit(
        d.id,
        {
          status: kind === 'trash' ? 'trashed' : 'archived',
          purgeAt: DateTime.now().plus({ days: 30 }).toISO(),
        },
        kind === 'trash' ? 'Moved to Trash' : 'Archived',
      )
      setTab(tab)
      notify(kind === 'trash' ? 'Moved to Trash' : 'Archived draft')
    } else
      apply(
        { status: 'draft', scheduledAt: null, planAt: null, purgeAt: null },
        kind === 'cancel' ? 'Schedule canceled' : 'Draft restored',
      )
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    const timer = setInterval(simulateDue, 5000)
    const resize = () => {
      side(!narrow())
      setPreview(innerWidth >= 1090)
    }
    const screen = matchMedia('(max-width: 780px)')
    screen.addEventListener('change', resize)
    return () => {
      clearInterval(timer)
      screen.removeEventListener('change', resize)
    }
  }, [])
  useEffect(() => {
    if (d && tab !== tabOf(d)) showTab(tabOf(d))
  }, [d, tab])
  useEffect(() => {
    const keys = (e) => {
      if (e.altKey && e.code === 'KeyN' && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        newDraft()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  const button = !visible && icon(PanelLeftOpen, 'Show sidebar', () => side(true))
  const data = {
    ...state,
    conversations: Object.fromEntries(state.drafts.map((row) => [row.id, row.comments.length])),
  }
  return (
    <>
      <div className="demoBar">
        <button className="demoTitle" onClick={() => open('help')} aria-label="Explore demo">
          <CircleHelp size={17} />
          Interactive demo
        </button>
        <span>Sample accounts only. Refresh to clear edits.</span>
        <small>Nothing posts publicly. Refresh to clear edits.</small>
        <div className="grow" />
        <button onClick={() => open('reset')} aria-label="Reset demo">
          <RotateCcw size={15} />
          <span>Reset</span>
        </button>
        <a href="https://postdesk.fyi/docs" target="_blank" rel="noreferrer">
          Self-host Postdesk <ArrowUpRight size={15} />
        </a>
      </div>
      <main
        className={
          'app ' +
          (visible ? 'open ' : '') +
          (preview && view === 'Write' && d ? 'with-preview ' : '') +
          (!mobile ? 'desktop' : '')
        }
      >
        {message && (
          <div className="toast" role="status">
            {message}
          </div>
        )}
        {visible && (
          <>
            <div className="backdrop" onClick={() => side(false)} />
            <Sidebar
              {...{
                state,
                active,
                accountId,
                scope,
                view,
                tab,
                setTab,
                select,
                navigate,
                open,
                newDraft,
                visible,
                query,
                setQuery,
              }}
              toggle={() => side(false)}
            />
          </>
        )}
        {view === 'Plan' ? (
          <Calendar {...{ state, button, select, accountId, open, reload, notify }} />
        ) : view === 'Analyze' ? (
          <Reports {...{ state, button, select, accountId }} />
        ) : d ? (
          <Editor
            key={d.id}
            {...{ d, update, open, change, button, setIndex, preview, setPreview, mobile, setMobile }}
            state={data}
            tabIndex={index}
            saving="In this tab"
            duplicate={() => add({ ...parts(d), title: 'Copy of ' + (d.title || 'draft'), planAt: null })}
          />
        ) : (
          <section className="column">
            <div className="toolbar">
              {button}
              <h2>{tab}</h2>
            </div>
            <div className="blank">
              <h2>No items in {tab}</h2>
              <button className="btn primary" onClick={newDraft}>
                New draft
              </button>
            </div>
          </section>
        )}
        {modal && (
          <Panel
            key={modal.kind}
            {...{
              modal,
              state,
              d,
              index,
              close,
              open,
              scope,
              accountId,
              apply,
              notify,
              navigate,
              add,
              change,
              theme,
              setTheme,
            }}
          />
        )}
      </main>
    </>
  )
}
createRoot(document.querySelector('#root')).render(<Demo />)
