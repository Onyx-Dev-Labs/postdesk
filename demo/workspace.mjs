import { DateTime } from 'luxon'
import { readSlots, writeSlots, reservations } from '../server/calendar.mjs'

// A module instance belongs to one document. No storage, even between tabs.
const stamp = () => new Date().toISOString()
let sequence = 0
export function target(accountId, ...texts) {
  return { accountId, posts: texts.map((text) => ({ text, mediaIds: [] })) }
}
function draft(data) {
  const now = stamp()
  return {
    id: ++sequence,
    version: 1,
    title: '',
    author: 'You',
    tags: [],
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    receipts: [],
    comments: [],
    history: [],
    ...data,
  }
}
function samples() {
  const now = DateTime.local()
  const accounts = [
    ['Paperplane', '@paperplane'],
    ['Sundial', '@sundial'],
    ['Maya Chen', '@mayac'],
    ['Maya Chen', 'Maya Chen'],
  ].map(([name, handle], i) => ({
    id: i + 1,
    platform: i === 3 ? 'linkedin' : 'x',
    name,
    handle,
    method: 'demo',
    ...readSlots('["09:00","13:30","17:00"]'),
  }))
  const drafts = []
  function add(title, author, minutes, targets, tags = [], day, hour = 10) {
    const at = now.minus({ minutes }).toUTC().toISO()
    const time = now
      .plus({ days: day ?? 0 })
      .startOf('day')
      .plus({ hours: hour })
      .toUTC()
      .toISO()
    const timing =
      day === undefined
        ? {}
        : day < 0
          ? { status: 'posted', postedAt: time }
          : { status: 'scheduled', scheduledAt: time }
    drafts.push(draft({ title, author, createdAt: at, updatedAt: at, targets, tags, ...timing }))
  }
  const first = target(
    1,
    'Meet Paperplane for Mac.\n\nA quieter place to plan your next trip. Save the places you love, sketch out a route, and take it all offline.',
    'Start a collection on your Mac and it’s already on your phone when you walk out the door.',
  )
  first.posts[0].mediaIds = [1]
  add(
    'Introducing Paperplane for Mac',
    'Grokbot',
    4,
    [
      first,
      target(
        4,
        'We built Paperplane for the way we plan trips, with a dozen open tabs and a long list of saved places.\n\nToday we’re bringing it to Mac. Collect your favorite stops, map a route and keep it all with you offline.',
      ),
    ],
    ['Launch'],
  )
  add(
    'A better way to save places',
    'You',
    35,
    [
      target(
        1,
        'The best travel tips are usually buried in a group chat. Now you can save them to your map in one click.',
      ),
    ],
    ['Product'],
  )
  add('Designing for focus', 'Scout', 82, [
    target(
      2,
      'Sundial now keeps your focus blocks in sync with your calendar. Here’s how we handle last-minute changes.',
    ),
  ])
  drafts.at(-1).planAt = now
    .plus({ days: 2 })
    .set({ hour: 14, minute: 30, second: 0, millisecond: 0 })
    .toUTC()
    .toISO()
  add(
    'What we learned building offline',
    'You',
    1500,
    [
      target(
        4,
        'When the train goes through a tunnel, the map should still work. That one requirement changed how we built our trip planner.',
      ),
    ],
    ['Engineering'],
  )
  add('Friday build notes', 'You', 2900, [
    target(3, 'This week I spent more time walking with a notebook than sitting at a desk.'),
  ])
  add(
    'Weekend guide',
    'You',
    90,
    [target(1, 'A weekend guide for anyone who likes to leave room for a detour.')],
    ['Guides'],
    1,
  )
  add(
    'Weekly update',
    'Scout',
    1600,
    [target(2, 'We added a shortcut to move your next focus block.')],
    [],
    3,
    13,
  )
  add(
    'Travel journals',
    'Grokbot',
    180,
    [target(4, 'Our first field test was a week in Lisbon. Here’s what we changed after day one.')],
    [],
    4,
    11,
  )
  add('Design notes', 'You', 480, [target(3, 'I keep my best design ideas on a paper map.')], [], 6, 9)
  add(
    'Map details',
    'You',
    3400,
    [target(1, 'Map labels now stay readable at every zoom level.')],
    [],
    -1,
  )
  add(
    'A small milestone',
    'You',
    6100,
    [target(4, 'We shared our first desktop build with early testers this week.')],
    [],
    -3,
  )
  add(
    'A quieter morning',
    'Scout',
    9200,
    [target(2, 'Try starting your day with one uninterrupted hour.')],
    [],
    -5,
  )
  return {
    publicDemo: true,
    live: false,
    accounts,
    drafts,
    zone: now.zoneName,
    media: [{ id: 1, mime: 'image/png', alt: 'A paper plane over a coastal mountain range at sunset.' }],
  }
}
let state = samples()
let undo
const listeners = new Set()
export const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const snapshot = () => state
function commit(changes) {
  state = { ...state, ...changes }
  for (const fn of listeners) fn()
}
export function create(data) {
  const row = draft(data)
  commit({ drafts: [row, ...state.drafts] })
  return row
}
function changed(d, patch, action) {
  const at = stamp()
  return {
    ...d,
    ...patch,
    version: d.version + 1,
    updatedAt: at,
    history: action ? [{ at, action }, ...d.history] : d.history,
  }
}
export function edit(id, patch, action) {
  let result
  commit({ drafts: state.drafts.map((d) => (d.id === id ? (result = changed(d, patch, action)) : d)) })
  return result
}
export function purge(id) {
  commit({ drafts: state.drafts.filter((d) => d.id !== id) })
}
export function simulateDue() {
  const due = state.drafts.filter(
    (d) => d.status === 'scheduled' && Date.parse(d.scheduledAt) <= Date.now(),
  )
  if (due.length)
    commit({
      drafts: state.drafts.map((d) =>
        due.includes(d)
          ? changed(
              d,
              { status: 'posted', postedAt: d.scheduledAt, scheduledAt: null },
              'Simulated at scheduled time',
            )
          : d,
      ),
    })
}
function calendar(body) {
  const drafts = state.drafts
  const conflict = () => {
    throw Object.assign(new Error('The calendar changed. Choose a new time.'), { status: 409 })
  }
  if (body.action === 'undo') {
    if (!undo || body.undo !== undo || drafts !== undo.after) conflict()
    const previous = undo.before
    undo = null
    commit({ drafts: previous })
    return {}
  }
  const find = (id, version) =>
    drafts.find(
      (d) => d.id === id && d.version === version && ['draft', 'scheduled'].includes(d.status),
    ) || conflict()
  const before = drafts.slice()
  if (body.action === 'create') {
    const row = create(body.data)
    before.unshift({ ...row, planAt: null })
  } else {
    const row = find(body.id, body.version)
    const time = (d) => d.scheduledAt || d.planAt
    const move = (d, at) =>
      changed(
        d,
        d.status === 'scheduled'
          ? { scheduledAt: at, status: at ? 'scheduled' : 'draft' }
          : { planAt: at },
        'Changed calendar time',
      )
    const other = body.action === 'swap' ? find(body.otherId, body.otherVersion) : null
    const remaining = drafts.filter((d) => d !== row && d !== other)
    function check(d, at) {
      if (
        at &&
        (Date.parse(at) <= Date.now() ||
          reservations(
            remaining,
            d.targets.map((t) => t.accountId),
          )(DateTime.fromISO(at)))
      )
        conflict()
    }
    check(row, other ? time(other) : body.at)
    if (other) check(other, time(row))
    commit({
      drafts: drafts.map((d) =>
        d === row ? move(d, other ? time(other) : body.at) : d === other ? move(d, time(row)) : d,
      ),
    })
  }
  undo = { before, after: state.drafts }
  return { undo }
}

// Used only by the shared calendar and posting-time components. Never fall back to HTTP.
export async function api(path, body) {
  if (path === '/api/calendar') return calendar(body)
  if (path === '/api/analytics') return { suggestedTimes: {} }
  if (path === '/api/slots') {
    const slots = readSlots(writeSlots(undefined, body.weeklySlots))
    commit({ accounts: state.accounts.map((a) => (a.id === body.id ? { ...a, ...slots } : a)) })
    return {}
  }
  throw new Error('This action is unavailable in the public demo.')
}
