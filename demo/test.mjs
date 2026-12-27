import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { api, create, edit, snapshot, simulateDue, target } from './workspace.mjs'
const fixture = create({ targets: [target(2, 'Test schedule')] })
edit(fixture.id, { status: 'scheduled', scheduledAt: new Date(Date.now() - 2000).toISOString() })
simulateDue()
assert.equal(snapshot().drafts[0].status, 'posted')
await assert.rejects(api('/api/login'))
const queued = snapshot().drafts.filter((d) => d.status === 'scheduled')
const [first, second] = queued
const { undo } = await api('/api/calendar', {
  action: 'swap',
  id: first.id,
  version: first.version,
  otherId: second.id,
  otherVersion: second.version,
})
assert.equal(snapshot().drafts.find((d) => d.id === first.id).scheduledAt, second.scheduledAt)
await api('/api/calendar', { action: 'undo', undo })
assert.equal(snapshot().drafts.find((d) => d.id === first.id).scheduledAt, first.scheduledAt)
const exe = [
  process.env.CHROME_PATH,
  chromium.executablePath(),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p))
const browser = await chromium.launch({ executablePath: exe })
const origin = 'https://demo.invalid'
const dist = fileURLToPath(new URL('./dist', import.meta.url))
const csp = readFileSync(dist + '/_headers', 'utf8').match(/Content-Security-Policy: (.*)/)[1]
assert.match(csp, /connect-src 'none'/)
const errors = []
const context = await browser.newContext()
await context.route('**/*', (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (
    url.origin !== origin ||
    request.method() !== 'GET' ||
    !/^\/(assets\/[\w.-]+\.(js|css|woff2)|icon.svg|coast.png)?$/.test(url.pathname)
  ) {
    errors.push('Unexpected request ' + url.pathname)
    return route.abort()
  }
  const path = dist + (url.pathname === '/' ? '/index.html' : url.pathname)
  if (path.endsWith('.js'))
    assert.doesNotMatch(
      readFileSync(path, 'utf8'),
      /\bfetch\(|app\.postdesk\.fyi|XMLHttpRequest|sendBeacon|x-postdesk/,
    )
  return route.fulfill({ path, headers: { 'Content-Security-Policy': csp } })
})
async function pageAt(width) {
  const page = await context.newPage()
  await page.setViewportSize({ width, height: 900 })
  page.setDefaultTimeout(3500)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150))
  })
  await page.goto(origin)
  await page.getByLabel('Draft title').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page
}
const snap = async (page, name) => {
  if (process.env.DEMO_IMAGES)
    await page.screenshot({ path: process.env.DEMO_IMAGES + '/' + name + '.png' })
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
try {
  const page = await pageAt(1440)
  const original = await page.getByLabel('Post 1', { exact: true }).inputValue()
  await snap(page, 'write')
  await page.getByLabel('Post 1', { exact: true }).fill('A local <b>edit</b>')
  assert.equal(await page.locator('.preview .copy').first().textContent(), 'A local <b>edit</b>')
  const other = await pageAt(390)
  assert.equal(await other.getByLabel('Post 1', { exact: true }).inputValue(), original)
  await snap(other, 'mobile')
  await other.close()
  await page.locator('.target').nth(1).click()
  await page.locator('.device.li').waitFor()
  await page.locator('.target').first().click()
  await button(page, 'Add post below').last().click()
  await page.getByLabel('Post 3', { exact: true }).fill('Last post')
  await click(page, 'Review')
  await snap(page, 'review')
  await click(page, 'Simulate posting')
  await page.getByText('Simulated locally', { exact: false }).first().waitFor()
  await click(page, 'Analyze')
  await snap(page, 'analyze')
  await page.getByLabel('Analytics account').selectOption('3')
  await page.getByLabel('Date range').selectOption('7')
  assert.equal(await page.locator('.insBar').count(), 7)
  await click(page, 'Publishing activity')
  await page.getByText('Recent deliveries').waitFor()
  await click(page, 'Agents')
  await click(page, 'Load Grokbot draft')
  await click(page, 'Schedule')
  await click(page, 'Schedule demo post')
  await button(page, 'Cancel schedule').waitFor()
  await click(page, 'Plan')
  await page.locator('.planCard').first().waitFor()
  await snap(page, 'plan')
  await click(page, 'Posting times')
  await page.locator('dialog input[type=time]').fill('16:30')
  await click(page, 'Add')
  await page.locator('dialog .btn.primary').click()
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await click(page, 'Write')
  await click(page, 'Cancel schedule')
  await click(page, 'Choose destinations')
  await page.locator('dialog .demoRow').nth(1).click()
  await click(page, 'Apply destinations')
  assert.equal(await page.locator('.target').count(), 3)
  await click(page, 'Comments')
  await page.locator('dialog textarea').fill('Looks good.')
  await click(page, 'Add comment')
  await click(page, 'Reset demo')
  await page.locator('dialog .primary').click()
  await page.waitForLoadState('load')
  await page.locator('.target').first().waitFor()
  assert.equal(await page.getByLabel('Post 1', { exact: true }).inputValue(), original)
  assert.deepEqual(
    await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]),
    [0, 0, ''],
  )
  await page.close()
  for (const width of [320, 390, 768, 820, 1050, 1200]) {
    const p = await pageAt(width)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    for (const el of await p.locator('.demoBar a,.toolbar .primary,.toolbar .secondary').all()) {
      const box = await el.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1, 'Toolbar overflow at ' + width)
    }
    if (width <= 780) {
      await click(p, 'Show sidebar')
      await click(p, 'Plan')
      await p.locator('.planCard').first().waitFor()
      await click(p, 'Show sidebar')
      await click(p, 'Analyze')
      await p.getByLabel('Chart metric').waitFor()
      await click(p, 'Show sidebar')
      await click(p, 'Write')
      await click(p, 'Toggle preview')
      await click(p, 'Close preview')
    }
    await click(p, 'Review')
    await click(p, 'Simulate posting')
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log(
    'Demo checks passed: simulated posts, calendar and undo, previews, accounts, charts, comments, reset, tab isolation and mobile. Static assets only.',
  )
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
