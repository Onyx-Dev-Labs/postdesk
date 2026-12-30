const page = (title, body, composer = false) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="postdesk-x-sim" content="1" />
  <title>${title}</title>
  <style>
    :root { color-scheme: light; font-family: Inter, system-ui, sans-serif; }
    body { margin: 0; background: #f7f9f9; color: #0f1419; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 16px 24px; background: #fff; border-bottom: 1px solid #eff3f4; }
    main { max-width: 640px; margin: 24px auto; background: #fff; border: 1px solid #eff3f4; border-radius: 16px; padding: 20px; }
    .banner { background: #fff8e8; border: 1px solid #f0d48a; padding: 10px 12px; border-radius: 10px; margin-bottom: 16px; }
    button, .account { font: inherit; }
    button { background: #0f1419; color: #fff; border: 0; border-radius: 999px; padding: 8px 16px; cursor: pointer; }
    button.secondary { background: #fff; color: #0f1419; border: 1px solid #cfd9de; }
    textarea { width: 100%; min-height: 120px; font: inherit; padding: 12px; border-radius: 12px; border: 1px solid #cfd9de; box-sizing: border-box; }
    .muted { color: #536471; }
    .switcher { position: relative; }
    .menu { position: absolute; right: 0; top: 110%; background: #fff; border: 1px solid #cfd9de; border-radius: 12px; padding: 8px; min-width: 220px; box-shadow: 0 8px 24px #0002; }
    .menu button { display: block; width: 100%; text-align: left; background: transparent; color: inherit; margin: 4px 0; }
    article { border-top: 1px solid #eff3f4; padding-top: 12px; margin-top: 12px; }
    .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #0f1419; color: #fff; padding: 12px 16px; border-radius: 8px; }
    .toast a { color: #1d9bf0; }
    body.composer header .switcher { display: none; }
  </style>
</head>
<body class="${composer ? 'composer' : ''}">
  <header>
    <strong>Simulated X</strong>
    ${
      composer
        ? ''
        : `<div class="switcher">
      <button type="button" class="secondary" data-testid="SideNav_AccountSwitcher_Button" id="account"></button>
      <div class="menu" id="menu" hidden></div>
    </div>`
    }
  </header>
  <main>${body}</main>
  <script src="/x-sim/app.js"></script>
</body>
</html>`

const appJs = `const accounts = [
  { handle: '@otherpit', name: 'Other Pit' },
  { handle: '@bbqpitmap', name: 'BBQ Pit Map' },
  { handle: '@paperplane', name: 'Paperplane' },
]
const params = new URLSearchParams(location.search)
if (params.get('account') === 'unknown') sessionStorage.setItem('x-sim-account', '')
else if (sessionStorage.getItem('x-sim-account') == null) sessionStorage.setItem('x-sim-account', '@otherpit')
const current = () => sessionStorage.getItem('x-sim-account') || ''
const accountButton = document.getElementById('account')
const menu = document.getElementById('menu')
function renderAccount() {
  if (!accountButton) return
  const handle = current()
  accountButton.textContent = handle ? handle + ' · Account' : 'Account unavailable'
  menu.innerHTML = accounts
    .map((a) => '<button type="button" data-handle="' + a.handle + '">' + a.name + ' ' + a.handle + '</button>')
    .join('')
}
if (accountButton) {
  accountButton.onclick = () => {
    menu.hidden = !menu.hidden
  }
  menu.onclick = (event) => {
    const handle = event.target.dataset.handle
    if (!handle) return
    sessionStorage.setItem('x-sim-account', handle)
    menu.hidden = true
    renderAccount()
    window.dispatchEvent(new Event('x-sim-account'))
  }
}
renderAccount()
const originals = {
  '42424202': { handle: '@weekendcook', name: 'Weekend Cook', text: 'Anyone know a good Saturday barbecue spot nearby?' },
  '42424201': { handle: '@hungryguest', name: 'Hungry Guest', text: 'Thanks @bbqpitmap — which pit is still serving tonight?' },
}
if (params.get('existing') === '1') {
  const replyTo = params.get('in_reply_to') || location.pathname.split('/').pop()
  sessionStorage.setItem(
    'x-sim-existing-' + replyTo,
    JSON.stringify([{ handle: 'bbqpitmap', id: '11111111', reply: params.get('text') || 'Saturday hours are 11 to 9. The trailer by the river is the one with the blue awning.' }]),
  )
}
const conversation = document.getElementById('conversation')
if (conversation) {
  const replyTo = conversation.dataset.replyTo
  const original = originals[replyTo] || { handle: '@author', name: 'Author', text: 'Original post ' + replyTo }
  const renderConversation = (includeLast) => {
    const existing = JSON.parse(sessionStorage.getItem('x-sim-existing-' + replyTo) || '[]')
    const last = JSON.parse(sessionStorage.getItem('x-sim-last') || '{}')
    const replies = existing.slice()
    if (includeLast && last.replyTo === replyTo && last.id) replies.push(last)
    conversation.innerHTML =
      '<article data-testid="tweet"><strong>' + original.name + ' ' + original.handle + '</strong>' +
      '<p data-testid="tweetText">' + original.text + '</p>' +
      '<p class="muted"><a href="/x-sim/i/status/' + replyTo + '">https://x.com/i/status/' + replyTo + '</a></p></article>' +
      replies.map((item) =>
        '<article data-testid="tweet"><strong>@' + item.handle + '</strong>' +
        '<p data-testid="tweetText">' + item.reply + '</p>' +
        '<p class="muted"><a href="/x-sim/' + item.handle + '/status/' + item.id + '">https://x.com/' + item.handle + '/status/' + item.id + '</a></p></article>'
      ).join('')
    if (includeLast && last.replyTo === replyTo && last.id && params.get('toast') !== '0') {
      const toast = document.createElement('div')
      toast.className = 'toast'
      toast.dataset.testid = 'toast'
      toast.innerHTML = 'Your post was sent. <a href="/x-sim/' + last.handle + '/status/' + last.id + '">View</a>'
      document.body.append(toast)
    }
  }
  conversation.textContent = 'Loading conversation…'
  setTimeout(() => renderConversation(params.get('late') !== '1'), 900)
  if (params.get('late') === '1') setTimeout(() => renderConversation(true), 2400)
}
const reply = document.getElementById('reply')
const send = document.getElementById('send')
if (send && reply) {
  send.onclick = () => {
    const handle = (sessionStorage.getItem('x-sim-account') || '').replace(/^@/, '')
    if (!handle) {
      alert('The active account is unknown.')
      return
    }
    const id = String(Date.now())
    const replyTo = new URLSearchParams(location.search).get('in_reply_to') || ''
    sessionStorage.setItem(
      'x-sim-last',
      JSON.stringify({ handle, id, reply: reply.value, replyTo }),
    )
    const after = params.get('after') || sessionStorage.getItem('x-sim-after') || 'conversation'
    if (after === 'status') location.assign('/x-sim/' + handle + '/status/' + id)
    else if (after === 'late') location.assign('/x-sim/i/status/' + replyTo + '?late=1')
    else location.assign('/x-sim/i/status/' + replyTo + (after === 'toast' ? '?toast=1' : ''))
  }
}
const copy = document.getElementById('copy')
if (copy) {
  const last = JSON.parse(sessionStorage.getItem('x-sim-last') || '{}')
  copy.textContent = last.reply || 'Simulated reply'
}
const cancel = document.getElementById('cancel')
if (cancel) {
  cancel.onclick = () => {
    const replyTo = new URLSearchParams(location.search).get('in_reply_to') || ''
    location.assign('/x-sim/i/status/' + replyTo)
  }
}
`

export function serveXSim(url) {
  if (url.pathname === '/x-sim/app.js') {
    return new Response(appJs, {
      headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }
  if (url.pathname === '/x-sim' || url.pathname === '/x-sim/') {
    return html(
      'Simulated X home',
      `<div class="banner">This is a local simulation. Nothing is published to X.</div>
       <p>Use the account switcher in the header to change the active simulated account. The Postdesk extension reads the visible handle and never switches accounts for you.</p>
       <p class="muted">Start from a reply in Postdesk. After X blocks a restricted reply, the extension opens this site.</p>`,
    )
  }
  const conversation = /^\/x-sim\/i\/status\/([1-9]\d{0,19})$/.exec(url.pathname)
  if (conversation) {
    return html(
      'Simulated X conversation',
      `<div class="banner">Simulated conversation. After Reply, X returns here and may show a toast. Opening this page does not mark the Postdesk draft as posted.</div>
       <div id="conversation" data-reply-to="${conversation[1]}"></div>`,
    )
  }
  if (url.pathname === '/x-sim/intent') {
    const replyTo = url.searchParams.get('in_reply_to') || ''
    const text = url.searchParams.get('text') || ''
    return html(
      'Simulated X reply',
      `<div class="banner">Simulated composer. The account switcher is hidden here, as it can be on X. Click Reply yourself. Opening this page does not mark the Postdesk draft as posted.</div>
       <p class="muted">Replying to post ${escapeHtml(replyTo)}</p>
       <label>Reply text<textarea id="reply">${escapeHtml(text)}</textarea></label>
       <p><button type="button" id="send">Reply</button></p>
       <p><button type="button" class="secondary" id="cancel">Cancel</button></p>`,
      true,
    )
  }
  const posted = /^\/x-sim\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,19})$/.exec(url.pathname)
  if (posted) {
    return html(
      'Simulated X post',
      `<div class="banner">Simulated publication. The extension can observe this page and mark the Postdesk draft as posted.</div>
       <article data-testid="tweet">
         <strong>@${escapeHtml(posted[1])}</strong>
         <p id="copy" data-testid="tweetText"></p>
         <p class="muted"><a href="/x-sim/${escapeHtml(posted[1])}/status/${escapeHtml(posted[2])}">https://x.com/${escapeHtml(posted[1])}/status/${escapeHtml(posted[2])}</a></p>
         <p class="muted">Replying to ${escapeHtml(url.searchParams.get('in_reply_to') || '')}</p>
       </article>`,
    )
  }
  return null
}

function html(title, body, composer = false) {
  return new Response(page(title, body, composer), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
