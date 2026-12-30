const status = document.getElementById('status')
chrome.runtime.sendMessage({ type: 'status' }).then((result) => {
  status.textContent = result?.paired
    ? 'Paired with Postdesk. Restricted replies can open here.'
    : 'Open Postdesk to pair automatically, or pair this tab for a self-hosted workspace.'
})
document.getElementById('pair').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url) return
  const origin = new URL(tab.url).origin
  const granted = await chrome.permissions.request({ origins: [origin + '/*'] })
  if (!granted) {
    status.textContent = 'Permission for this Postdesk origin was not granted.'
    return
  }
  const id = 'postdesk-' + origin.replace(/[^a-z0-9]+/gi, '-')
  await chrome.scripting.unregisterContentScripts({ ids: [id] }).catch(() => {})
  await chrome.scripting.registerContentScripts([
    { id, matches: [origin + '/*'], js: ['postdesk.js'], runAt: 'document_idle' },
  ])
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['postdesk.js'] })
  status.textContent = 'Reload the Postdesk tab to finish pairing.'
}
