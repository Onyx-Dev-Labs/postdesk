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
  await chrome.permissions.request({ origins: [origin + '/*'] })
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['postdesk.js'] })
  status.textContent = 'Reload the Postdesk tab to finish pairing.'
}
