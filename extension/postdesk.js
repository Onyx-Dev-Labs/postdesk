const source = 'postdesk-extension'

function pageMessage(data) {
  window.postMessage({ source, ...data }, location.origin)
}

async function send(message) {
  return chrome.runtime.sendMessage(message)
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type !== 'proxy') return
  const headers = { authorization: 'Bearer ' + message.token }
  if (message.body) headers['content-type'] = 'application/json'
  fetch(message.path, {
    method: message.body ? 'POST' : 'GET',
    headers,
    credentials: 'include',
    body: message.body ? JSON.stringify(message.body) : undefined,
  })
    .then(async (response) => {
      const type = response.headers.get('content-type') || ''
      const result = type.includes('application/json') ? await response.json().catch(() => null) : null
      reply(response.ok && result ? { result } : { error: result?.error || 'Postdesk request failed' })
    })
    .catch((error) => reply({ error: error.message }))
  return true
})

window.addEventListener('message', async (event) => {
  if (event.source !== window || event.origin !== location.origin) return
  const data = event.data
  if (!data || data.source !== 'postdesk') return
  if (data.type === 'pair' && data.token) {
    await send({ type: 'pair', origin: location.origin, token: data.token })
    pageMessage({ type: 'paired' })
  }
  if (data.type === 'handoff' && data.job) {
    const result = await send({ type: 'handoff', job: data.job })
    pageMessage({ type: 'handoff-started', error: result?.error || null })
  }
  if (data.type === 'ping') {
    const status = await send({ type: 'status' })
    pageMessage({ type: 'pong', paired: !!status?.paired })
  }
})

if (document.querySelector('meta[name="postdesk-app"]')) {
  pageMessage({ type: 'ready' })
}
