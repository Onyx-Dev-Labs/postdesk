const overlayId = 'postdesk-reply-overlay'

function simulated() {
  return !!document.querySelector('meta[name="postdesk-x-sim"]')
}

function visibleHandle() {
  const button = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]')
  const text = button?.innerText || button?.textContent || ''
  const fromButton = text.match(/@([A-Za-z0-9_]{1,15})/)
  if (fromButton) return '@' + fromButton[1].toLowerCase()
  const profile = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]')
  const href = profile?.getAttribute('href') || ''
  const fromProfile = href.match(/^\/([A-Za-z0-9_]{1,15})\/?$/)
  if (fromProfile && !['home', 'explore', 'notifications', 'messages', 'i'].includes(fromProfile[1]))
    return '@' + fromProfile[1].toLowerCase()
  return ''
}

function show(message) {
  let node = document.getElementById(overlayId)
  if (!node) {
    node = document.createElement('div')
    node.id = overlayId
    document.documentElement.append(node)
  }
  node.innerHTML = '<strong>Postdesk reply</strong><p></p>'
  node.querySelector('p').textContent = message
}

function hide() {
  document.getElementById(overlayId)?.remove()
}

function observedUrl(job) {
  const path = location.pathname
  const match = simulated()
    ? path.match(/^\/x-sim\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,19})$/)
    : path.match(/^\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,19})/)
  if (!match) return ''
  if (match[2] === job.replyTo) return ''
  if ('@' + match[1].toLowerCase() !== job.handle.toLowerCase()) return ''
  const body = document.body?.innerText || ''
  if (job.text && !body.includes(job.text.slice(0, 80))) return ''
  return 'https://x.com/' + match[1] + '/status/' + match[2]
}

async function tick() {
  if (!simulated() && !/(^|\.)x\.com$|(^|\.)twitter\.com$/.test(location.hostname)) return
  if (simulated() && !location.pathname.startsWith('/x-sim')) return
  const { job, intent } = (await chrome.runtime.sendMessage({ type: 'account' })) || {}
  if (!job) {
    hide()
    return
  }
  const published = observedUrl(job)
  if (published) {
    show('Reply detected. Saving it in Postdesk…')
    const result = await chrome.runtime.sendMessage({ type: 'published', url: published })
    show(
      result?.ok ? 'Reply marked as posted in Postdesk.' : result?.error || 'Could not save the reply.',
    )
    return
  }
  const handle = visibleHandle()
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
  if (
    intent &&
    location.href !== intent &&
    !location.pathname.includes('/intent/') &&
    !location.pathname.startsWith('/x-sim/intent')
  ) {
    show('Correct account is active. Opening the prefilled reply…')
    location.assign(intent)
    return
  }
  show('Reply is filled in. Click Reply on X to publish. Postdesk will mark it posted after it appears.')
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
