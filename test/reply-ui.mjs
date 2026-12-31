// Demo workspace. Blocked replies open the X intent; Postdesk never marks them posted by itself.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const executablePath = [chromium.executablePath(), process.env.CHROME_PATH].find(
  (path) => path && existsSync(path),
)
assert(executablePath, 'Install Playwright Chromium to run the reply UI test')

const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
await new Promise((resolve) => probe.close(resolve))
const origin = 'http://127.0.0.1:' + port
const folder = mkdtempSync(join(tmpdir(), 'postdesk-reply-'))
const service = spawn(process.execPath, ['server/demo.mjs'], {
  env: { ...process.env, PORT: String(port), DATA_DIR: folder, POSTDESK_MODE: 'demo' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await Promise.race([
    once(service.stdout, 'data', { signal: AbortSignal.timeout(10000) }),
    once(service, 'exit').then(() => {
      throw new Error('Demo server exited before startup')
    }),
  ])
  browser = await chromium.launch({ executablePath, headless: true })
  const page = await browser.newPage()
  const opened = []
  await page.context().route('https://x.com/**', (route) => {
    opened.push(route.request().url())
    return route.abort()
  })
  await page.goto(origin)
  await page.getByRole('button', { name: 'Thanks for the pit tip' }).click()
  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  await page.getByText('Simulated reply as @bbqpitmap').waitFor()
  const posted = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Thanks for the pit tip')
  })
  assert.equal(posted.status, 'posted')
  console.log('Passed demo direct-success reply without contacting X')

  await page.getByRole('button', { name: 'Reply about weekend hours' }).click()
  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  await dialog.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  await dialog
    .getByText("X will post as whichever account you're signed into on X. Make sure it's @bbqpitmap.")
    .waitFor()
  const popupPromise = page.waitForEvent('popup')
  await dialog.getByRole('button', { name: 'Open X', exact: true }).click()
  const popup = await popupPromise
  for (let i = 0; i < 50 && !opened.length; i++) await new Promise((resolve) => setTimeout(resolve, 100))
  assert.ok(opened.length, 'Open X should request the reply intent')
  const intent = new URL(opened.at(-1))
  assert.equal(intent.origin + intent.pathname, 'https://x.com/intent/tweet')
  assert.equal(intent.searchParams.get('in_reply_to'), '42424202')
  assert.equal(
    intent.searchParams.get('text'),
    'Saturday hours are 11 to 9. The trailer by the river is the one with the blue awning.',
  )
  await popup.close()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'It posted', exact: true }).waitFor()
  await page.getByRole('button', { name: "It didn't post", exact: true }).waitFor()
  const waiting = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Reply about weekend hours')
  })
  assert.equal(waiting.status, 'replying')
  await page.reload()
  await page.getByRole('button', { name: 'Reply about weekend hours' }).click()
  await page.getByRole('button', { name: "It didn't post", exact: true }).click()
  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).waitFor()
  const restored = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Reply about weekend hours')
  })
  assert.equal(restored.status, 'draft')

  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  await dialog.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  await dialog.getByRole('button', { name: 'Open X', exact: true }).waitFor()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Reply about weekend hours' }).click()
  await page.getByRole('button', { name: 'It posted', exact: true }).click()
  await page.getByText('Confirmed by you').waitFor()
  const confirmed = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Reply about weekend hours')
  })
  assert.equal(confirmed.status, 'posted')
  console.log('Passed blocked reply, intent URL, It posted, and It did not post')
} finally {
  await browser?.close()
  service.kill('SIGTERM')
  await once(service, 'exit').catch(() => {})
  rmSync(folder, { recursive: true, force: true })
}
