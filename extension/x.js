const overlayId = 'postdesk-reply-overlay'
const detect = globalThis.PostdeskDetect
let overlayKey = ''
let confirmOpen = false
let ticking = false

function simulated() {
  return !!document.querySelector('meta[name="postdesk-x-sim"]')
}

function originalUrl(job) {
  return job.demo
    ? job.origin + '/x-sim/i/status/' + job.replyTo
    : 'https://x.com/i/status/' + job.replyTo
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function show(message, actions = []) {
  const key = JSON.stringify({ message, actions: actions.map((action) => action.id), confirmOpen })
  let node = document.getElementById(overlayId)
  if (node && overlayKey === key) return
  const typed = node?.querySelector('input[name="url"]')?.value || ''
  if (!node) {
    node = document.createElement('div')
    node.id = overlayId
    document.documentElement.append(node)
  }
  node.replaceChildren()
  const title = document.createElement('strong')
  title.textContent = 'Postdesk reply'
  const text = document.createElement('p')
  text.textContent = message
  node.append(title, text)
  const row = document.createElement('div')
  row.className = 'actions'
  for (const action of actions) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = action.label
    button.addEventListener('click', action.onClick)
    row.append(button)
  }
  if (actions.length) node.append(row)
  if (confirmOpen) node.append(confirmForm(typed))
  overlayKey = key
}

function hide() {
  document.getElementById(overlayId)?.remove()
  overlayKey = ''
  confirmOpen = false
}

function confirmForm(typed) {
  const form = document.createElement('form')
  const label = document.createElement('label')
  label.textContent = 'Reply URL'
  const input = document.createElement('input')
  input.name = 'url'
  input.type = 'url'
  input.required = true
  input.placeholder = 'https://x.com/handle/status/…'
  input.value = typed
  label.append(input)
  const button = document.createElement('button')
  button.type = 'submit'
  button.textContent = 'Mark posted'
  form.append(label, button)
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const result = await chrome.runtime.sendMessage({ type: 'published', url: input.value })
    confirmOpen = false
    show(
      result?.ok ? 'Reply marked as posted in Postdesk.' : result?.error || 'Could not save the reply.',
    )
  })
  return form
}

function confirmAction() {
  return {
    id: 'confirm',
    label: confirmOpen ? 'Hide confirmation' : 'Confirm manually',
    onClick: () => {
      confirmOpen = !confirmOpen
      overlayKey = ''
      tick()
    },
  }
}

async function baseline(job) {
  const key = 'seen:' + job.id
  return (await chrome.storage.local.get(key))[key] || null
}

async function saveBaseline(job, ids) {
  await chrome.storage.local.set({ ['seen:' + job.id]: ids })
}

function composerOpened(job) {
  return sessionStorage.getItem('postdesk-opened-' + job.id) === '1'
}

function markComposerOpened(job) {
  sessionStorage.setItem('postdesk-opened-' + job.id, '1')
}

function composerForJob(job) {
  if (!detect.composerOpen(location)) return false
  const target = new URL(location.href).searchParams.get('in_reply_to')
  return !target || target === job.replyTo
}

async function conversationIds(job) {
  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    const ids = detect.collectStatusIds(document, location)
    if (ids.includes(job.replyTo) || document.querySelector('article')) {
      await sleep(700)
      const settled = detect.collectStatusIds(document, location)
      if (settled.includes(job.replyTo) || document.querySelector('article')) return settled
    }
    await sleep(200)
  }
  return null
}

async function markPublished(job, published) {
  show('Reply detected. Saving it in Postdesk…')
  const result = await chrome.runtime.sendMessage({ type: 'published', url: published.url })
  if (result?.ok) {
    await chrome.storage.local.remove('seen:' + job.id)
    sessionStorage.removeItem('postdesk-opened-' + job.id)
  }
  show(result?.ok ? 'Reply marked as posted in Postdesk.' : result?.error || 'Could not save the reply.')
}

function watchActions(job, intent) {
  const actions = [confirmAction()]
  if (intent) {
    actions.unshift({
      id: 'reopen',
      label: 'Open reply composer',
      onClick: () => location.assign(intent),
    })
  }
  return actions
}

async function tick() {
  if (ticking) return
  ticking = true
  try {
    await runTick()
  } finally {
    ticking = false
  }
}

async function runTick() {
  if (!simulated() && !/(^|\.)x\.com$|(^|\.)twitter\.com$/.test(location.hostname)) return
  if (simulated() && !location.pathname.startsWith('/x-sim')) return
  const { job, intent } = (await chrome.runtime.sendMessage({ type: 'account' })) || {}
  if (!job) {
    hide()
    return
  }
  const seen = (await baseline(job)) || []
  const published = detect.detectPublishedReply(job, document, location, seen)
  if (published) {
    await markPublished(job, published)
    return
  }
  const handle = detect.visibleHandle(document)
  const composer = composerForJob(job)
  if (composer) {
    markComposerOpened(job)
    if (!(await baseline(job))) await saveBaseline(job, detect.collectStatusIds(document, location))
    if (handle && handle !== job.handle.toLowerCase()) {
      show(
        'The active account changed. Switch back to ' +
          job.handle +
          ' with X’s account switcher before posting. Postdesk will not switch accounts for you.',
        [confirmAction()],
      )
      return
    }
    if (!handle) {
      show(
        'The composer may hide the account switcher. Confirm you are posting as ' +
          job.handle +
          ' before clicking Reply.',
        [confirmAction()],
      )
      return
    }
    show(
      'Reply is filled in. Click Reply on X to publish. Postdesk will mark it posted after it appears.',
      [confirmAction()],
    )
    return
  }
  if (!handle) {
    show('The active X account could not be determined. The reply was not opened.')
    return
  }
  if (handle !== job.handle.toLowerCase()) {
    show(
      'Switch to ' +
        job.handle +
        ' with X’s account switcher. The reply stays closed until that account is active.',
    )
    return
  }
  if (!(await baseline(job))) {
    if (!location.href.startsWith(originalUrl(job))) {
      show('Correct account is active. Opening the original post to watch for your reply…')
      location.assign(originalUrl(job))
      return
    }
    show('Waiting for the original post to finish loading before watching for your reply…')
    const ids = await conversationIds(job)
    if (!ids) {
      show('The original post is still loading. The reply composer was not opened.')
      return
    }
    await saveBaseline(job, ids)
  }
  if (!composerOpened(job) && intent) {
    markComposerOpened(job)
    show('Correct account is active. Opening the prefilled reply…')
    location.assign(intent)
    return
  }
  show(
    'Watching for the published reply. The composer will not reopen unless you choose to open it.',
    watchActions(job, intent),
  )
}

const onX =
  !!document.querySelector('meta[name="postdesk-x-sim"]') ||
  /(^|\.)x\.com$|(^|\.)twitter\.com$/.test(location.hostname)
if (onX) {
  chrome.runtime.sendMessage({ type: 'refresh' }).finally(() => {
    tick()
    setInterval(tick, 800)
    window.addEventListener('x-sim-account', tick)
  })
}
