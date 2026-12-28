;(function (root) {
  const STATUS = /\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,19})/
  const RESERVED = ['home', 'explore', 'notifications', 'messages', 'i', 'compose', 'intent', 'search']

  function normalize(text) {
    return String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function statusFromHref(href) {
    if (!href) return null
    const match = String(href).match(STATUS)
    if (!match) return null
    return { handle: '@' + match[1].toLowerCase(), id: match[2] }
  }

  function visibleHandle(doc = document) {
    const button = doc.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]')
    const text = button?.innerText || button?.textContent || ''
    const fromButton = text.match(/@([A-Za-z0-9_]{1,15})/)
    if (fromButton) return '@' + fromButton[1].toLowerCase()
    const profile = doc.querySelector('[data-testid="AppTabBar_Profile_Link"]')
    const fromProfile = statusFromHref('https://x.com' + (profile?.getAttribute('href') || ''))
    if (fromProfile) return fromProfile.handle
    const href = profile?.getAttribute('href') || ''
    const bare = href.match(/^\/([A-Za-z0-9_]{1,15})\/?$/)
    if (bare && !RESERVED.includes(bare[1])) return '@' + bare[1].toLowerCase()
    return ''
  }

  function composerOpen(loc = location) {
    const path = loc.pathname || ''
    return path.includes('/intent/') || path.includes('/compose/') || path.startsWith('/x-sim/intent')
  }

  function collectStatusIds(doc = document, loc = location) {
    const ids = new Set()
    const current = statusFromHref(loc.href)
    if (current) ids.add(current.id)
    for (const link of doc.querySelectorAll('a[href*="/status/"]')) {
      const parsed = statusFromHref(link.getAttribute('href') || link.href)
      if (parsed) ids.add(parsed.id)
    }
    return [...ids]
  }

  function pageHasTarget(job, doc, loc) {
    if ((loc.href || '').includes(job.replyTo) || (loc.pathname || '').includes(job.replyTo)) return true
    return collectStatusIds(doc, loc).includes(job.replyTo)
  }

  function textMatches(job, text) {
    const wanted = normalize(job.text)
    if (!wanted) return true
    return normalize(text).includes(wanted)
  }

  function candidate(job, parsed, baseline) {
    if (!parsed) return null
    if (parsed.id === job.replyTo) return null
    if (parsed.handle !== job.handle.toLowerCase()) return null
    if (baseline && baseline.includes(parsed.id)) return null
    return parsed
  }

  function toastReply(job, doc, baseline) {
    const toasts = [
      ...doc.querySelectorAll('[data-testid="toast"]'),
      ...doc.querySelectorAll('[role="alert"]'),
      ...doc.querySelectorAll('[data-testid="x-sim-toast"]'),
    ]
    for (const toast of toasts) {
      const label = normalize(toast.innerText || toast.textContent)
      if (!/sent|posted|published/i.test(label) && !toast.querySelector('a[href*="/status/"]')) continue
      for (const link of toast.querySelectorAll('a[href*="/status/"]')) {
        const parsed = candidate(job, statusFromHref(link.getAttribute('href') || link.href), baseline)
        if (parsed) return { ...parsed, source: 'toast' }
      }
    }
    return null
  }

  function articleReply(job, doc, loc, baseline) {
    if (!pageHasTarget(job, doc, loc) && !composerOpen(loc)) return null
    const articles = doc.querySelectorAll('article[data-testid="tweet"], article')
    for (const article of articles) {
      const link = [...article.querySelectorAll('a[href*="/status/"]')]
        .map((node) => statusFromHref(node.getAttribute('href') || node.href))
        .find(Boolean)
      const parsed = candidate(job, link, baseline)
      if (!parsed) continue
      const body =
        article.querySelector('[data-testid="tweetText"]')?.innerText ||
        article.querySelector('[data-testid="tweetText"]')?.textContent ||
        article.innerText ||
        article.textContent
      if (!textMatches(job, body)) continue
      return { ...parsed, source: 'article' }
    }
    return null
  }

  function statusPageReply(job, doc, loc, baseline) {
    const parsed = candidate(job, statusFromHref(loc.href), baseline)
    if (!parsed) return null
    if (!textMatches(job, doc.body?.innerText || doc.body?.textContent || '')) return null
    return { ...parsed, source: 'status' }
  }

  function detectPublishedReply(job, doc = document, loc = location, baseline = []) {
    const found =
      toastReply(job, doc, baseline) ||
      articleReply(job, doc, loc, baseline) ||
      statusPageReply(job, doc, loc, baseline)
    if (!found) return null
    const pageText = doc.body?.innerText || doc.body?.textContent || ''
    if (found.source !== 'toast' && !textMatches(job, pageText)) return null
    if (
      found.source === 'toast' &&
      normalize(job.text) &&
      pageText.includes(normalize(job.text).slice(0, 24))
    ) {
      if (!textMatches(job, pageText)) return null
    }
    return {
      id: found.id,
      handle: found.handle,
      source: found.source,
      url: 'https://x.com/' + found.handle.slice(1) + '/status/' + found.id,
    }
  }

  root.PostdeskDetect = {
    visibleHandle,
    composerOpen,
    collectStatusIds,
    detectPublishedReply,
    statusFromHref,
  }
})(globalThis)
