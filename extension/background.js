const pendingKey = 'pending'
const pairKey = 'pair'

async function pair() {
  return (await chrome.storage.local.get(pairKey))[pairKey] || null
}

async function pending() {
  return (await chrome.storage.local.get(pendingKey))[pendingKey] || null
}

function intentUrl(job) {
  if (job.demo) {
    const url = new URL('/x-sim/intent', job.origin)
    url.searchParams.set('in_reply_to', job.replyTo)
    url.searchParams.set('text', job.text)
    return url.href
  }
  const url = new URL('https://x.com/intent/post')
  url.searchParams.set('in_reply_to', job.replyTo)
  url.searchParams.set('text', job.text)
  return url.href
}

function homeUrl(job) {
  return job.demo ? new URL('/x-sim', job.origin).href : 'https://x.com/home'
}

async function readJson(response) {
  const type = response.headers.get('content-type') || ''
  if (!type.includes('application/json')) return null
  return response.json().catch(() => null)
}

async function api(path, body) {
  const auth = await pair()
  if (!auth) throw new Error('Pair the extension with Postdesk first.')
  const headers = { authorization: 'Bearer ' + auth.token }
  if (body) headers['content-type'] = 'application/json'
  try {
    const response = await fetch(auth.origin + path, {
      method: body ? 'POST' : 'GET',
      headers,
      credentials: 'include',
      redirect: 'manual',
      body: body ? JSON.stringify(body) : undefined,
    })
    const result = await readJson(response)
    if (response.ok && result) return result
    if (
      response.status !== 401 &&
      response.status !== 403 &&
      response.type !== 'opaqueredirect' &&
      response.status !== 0
    )
      throw new Error(result?.error || 'Postdesk request failed')
  } catch (error) {
    if (
      error.message &&
      !/Failed to fetch|Postdesk request failed/.test(error.message) &&
      error.name !== 'TypeError'
    )
      throw error
  }
  const tabs = await chrome.tabs.query({ url: auth.origin + '/*' })
  if (!tabs[0]?.id) throw new Error('Open the signed-in Postdesk tab to finish this reply.')
  const proxied = await chrome.tabs.sendMessage(tabs[0].id, {
    type: 'proxy',
    path,
    body,
    token: auth.token,
  })
  if (proxied?.error) throw new Error(proxied.error)
  if (!proxied?.result) throw new Error('Postdesk request failed')
  return proxied.result
}

async function openHandoff(job) {
  await chrome.storage.local.set({ [pendingKey]: job })
  const tab = await chrome.tabs.create({ url: homeUrl(job) })
  await chrome.storage.local.set({ tabId: tab.id })
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const task = (async () => {
    if (message?.type === 'pair' && message.origin && message.token) {
      await chrome.storage.local.set({ [pairKey]: { origin: message.origin, token: message.token } })
      return { ok: true }
    }
    if (message?.type === 'handoff' && message.job) {
      const auth = await pair()
      if (!auth) throw new Error('Pair the extension with Postdesk first.')
      await openHandoff({ ...message.job, origin: auth.origin })
      return { ok: true }
    }
    if (message?.type === 'status') {
      return { paired: !!(await pair()), pending: await pending() }
    }
    if (message?.type === 'account') {
      const job = await pending()
      return { job, intent: job ? intentUrl(job) : null }
    }
    if (message?.type === 'published' && message.url) {
      const job = await pending()
      if (!job) return { ok: false }
      const draft = await api('/api/extension/posted', {
        id: job.id,
        version: job.version,
        url: message.url,
      })
      await chrome.storage.local.remove([pendingKey, 'tabId', 'seen:' + job.id])
      return { ok: true, draft }
    }
    if (message?.type === 'refresh') {
      const auth = await pair()
      if (!auth) return { pending: null }
      const result = await api('/api/extension/pending')
      if (result.pending)
        await chrome.storage.local.set({ [pendingKey]: { ...result.pending, origin: auth.origin } })
      return result
    }
    return { ok: false }
  })()
  task.then(reply).catch((error) => reply({ error: error.message }))
  return true
})
