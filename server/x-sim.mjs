const page = (title, body) => `<!doctype html>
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
  </style>
</head>
<body>
  <header>
    <strong>Simulated X</strong>
    <div class="switcher">
      <button type="button" class="secondary" data-testid="SideNav_AccountSwitcher_Button" id="account"></button>
      <div class="menu" id="menu" hidden></div>
    </div>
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
  const handle = current()
  accountButton.textContent = handle ? handle + ' · Account' : 'Account unavailable'
  menu.innerHTML = accounts
    .map((a) => '<button type="button" data-handle="' + a.handle + '">' + a.name + ' ' + a.handle + '</button>')
    .join('')
}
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
renderAccount()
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
    sessionStorage.setItem(
      'x-sim-last',
      JSON.stringify({
        handle,
        id,
        reply: reply.value,
        replyTo: new URLSearchParams(location.search).get('in_reply_to') || '',
      }),
    )
    location.assign('/x-sim/' + handle + '/status/' + id)
  }
}
const copy = document.getElementById('copy')
if (copy) {
  const last = JSON.parse(sessionStorage.getItem('x-sim-last') || '{}')
  copy.textContent = last.reply || 'Simulated reply'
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
  if (url.pathname === '/x-sim/intent') {
    const replyTo = url.searchParams.get('in_reply_to') || ''
    const text = url.searchParams.get('text') || ''
    return html(
      'Simulated X reply',
      `<div class="banner">Simulated composer. Click Reply yourself. Opening this page does not mark the Postdesk draft as posted.</div>
       <p class="muted">Replying to post ${escapeHtml(replyTo)}</p>
       <label>Reply text<textarea id="reply">${escapeHtml(text)}</textarea></label>
       <p><button type="button" id="send">Reply</button></p>`,
    )
  }
  const posted = /^\/x-sim\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,19})$/.exec(url.pathname)
  if (posted) {
    return html(
      'Simulated X post',
      `<div class="banner">Simulated publication. The extension can observe this page and mark the Postdesk draft as posted.</div>
       <article data-testid="tweet">
         <strong>@${escapeHtml(posted[1])}</strong>
         <p id="copy"></p>
         <p class="muted">https://x.com/${escapeHtml(posted[1])}/status/${escapeHtml(posted[2])}</p>
       </article>`,
    )
  }
  return null
}

function html(title, body) {
  return new Response(page(title, body), {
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
