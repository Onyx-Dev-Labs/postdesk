const listeners = new Set()
let ready = false
let paired = false

function onMessage(event) {
  if (event.source !== window || event.origin !== location.origin) return
  const data = event.data
  if (!data || data.source !== 'postdesk-extension') return
  if (data.type === 'ready' || data.type === 'pong') {
    ready = true
    if (data.type === 'pong') paired = !!data.paired
    listeners.forEach((fn) => fn({ ready, paired }))
  }
  if (data.type === 'paired') {
    paired = true
    listeners.forEach((fn) => fn({ ready, paired }))
  }
  if (data.type === 'handoff-started') {
    listeners.forEach((fn) => fn({ ready, paired, handoffError: data.error }))
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', onMessage)
  window.postMessage({ source: 'postdesk', type: 'ping' }, location.origin)
}

export function extensionState() {
  return { ready, paired }
}

export function watchExtension(fn) {
  listeners.add(fn)
  fn({ ready, paired })
  return () => listeners.delete(fn)
}

export function pingExtension() {
  window.postMessage({ source: 'postdesk', type: 'ping' }, location.origin)
}

export async function pairExtension(api) {
  if (!ready) return false
  const { token } = await api('/api/extension/pair', {})
  window.postMessage({ source: 'postdesk', type: 'pair', token }, location.origin)
  return true
}

export function startExtensionHandoff(job) {
  window.postMessage({ source: 'postdesk', type: 'handoff', job }, location.origin)
}
