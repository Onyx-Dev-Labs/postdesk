const overlayId = 'postdesk-reply-overlay'
const detect = globalThis.PostdeskDetect

function simulated() {
  return !!document.querySelector('meta[name="postdesk-x-sim"]')
}

function originalUrl(job) {
  return job.demo
    ? job.origin + '/x-sim/i/status/' + job.replyTo
    : 'https://x.com/i/status/' + job.replyTo
}

function show(message, extra) {
  let node = document.getElementById(overlayId)
  if (!node) {
    node = document.createElement('div')
    node.id = overlayId
    document.documentElement.append(node)
  }
  node.innerHTML = '<strong>Postdesk reply</strong><p></p>'
  node.querySelector('p').textContent = message
  if (extra) node.append(extra)
}

function hide() {
  document.getElementById(overlayId)?.remove()
}

function confirmForm(job) {
  const form = document.createElement('form')
  form.innerHTML =
    '<label>Reply URL<input name="url" type="url" required placeholder="https://x.com/' +
    job.handle.slice(1) +
    '/status/…" /></label><button type="submit">Mark posted</button>'
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const url = new FormData(form).get('url')
    const result = await chrome.runtime.sendMessage({ type: 'published', url })
    show(
      result?.ok ? 'Reply marked as posted in Postdesk.' : result?.error || 'Could not save the reply.',
    )
  })
  return form
}

async function baseline(job) {
  const key = 'seen:' + job.id
  return (await chrome.storage.local.get(key))[key] || null
}

async function saveBaseline(job, ids) {
  await chrome.storage.local.set({ ['seen:' + job.id]: ids })
}

async function markPublished(job, published) {
  show('Reply detected. Saving it in Postdesk…')
  const result = await chrome.runtime.sendMessage({ type: 'published', url: published.url })
  if (result?.ok) await chrome.storage.local.remove('seen:' + job.id)
  show(result?.ok ? 'Reply marked as posted in Postdesk.' : result?.error || 'Could not save the reply.')
}

async function tick() {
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
  const composer = detect.composerOpen(location)
  if (composer) {
    if (!(await baseline(job))) await saveBaseline(job, detect.collectStatusIds(document, location))
    if (handle && handle !== job.handle.toLowerCase()) {
      show(
        'The active account changed. Switch back to ' +
          job.handle +
          ' with X’s account switcher before posting. Postdesk will not switch accounts for you.',
        confirmForm(job),
      )
      return
    }
    if (!handle) {
      show(
        'The composer may hide the account switcher. Confirm you are posting as ' +
          job.handle +
          ' before clicking Reply. If Postdesk cannot detect the published reply, paste its URL.',
        confirmForm(job),
      )
      return
    }
    show(
      'Reply is filled in. Click Reply on X to publish. Postdesk will mark it posted after it appears.',
      confirmForm(job),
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
    await saveBaseline(job, detect.collectStatusIds(document, location))
  }
  if (intent && location.href !== intent) {
    show('Correct account is active. Opening the prefilled reply…')
    location.assign(intent)
    return
  }
  show(
    'Waiting for the published reply. If it does not appear here, paste the reply URL.',
    confirmForm(job),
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
