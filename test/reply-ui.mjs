// Demo workspace plus the unpacked extension. Simulated X pages stay on localhost.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const executablePath = [chromium.executablePath(), process.env.CHROME_PATH].find(
  (path) => path && existsSync(path),
)
assert(executablePath, 'Install Playwright Chromium to load the unpacked extension')

const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
await new Promise((resolve) => probe.close(resolve))
const origin = 'http://127.0.0.1:' + port
const folder = mkdtempSync(join(tmpdir(), 'postdesk-reply-'))
const profile = mkdtempSync(join(tmpdir(), 'postdesk-ext-'))
const extension = resolve('extension')
const service = spawn(process.execPath, ['server/demo.mjs'], {
  env: { ...process.env, PORT: String(port), DATA_DIR: folder, POSTDESK_MODE: 'demo' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let context
try {
  await Promise.race([
    once(service.stdout, 'data', { signal: AbortSignal.timeout(10000) }),
    once(service, 'exit').then(() => {
      throw new Error('Demo server exited before startup')
    }),
  ])
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: false,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 860 },
  })
  const page = context.pages()[0] || (await context.newPage())
  page.setDefaultTimeout(10000)
  await page.goto(origin)
  await page.getByRole('button', { name: 'Write', exact: true }).click()
  await page.locator('.snippet').filter({ hasText: 'Thanks for the pit tip' }).click()
  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  const dialog = page.locator('dialog[open]')
  await dialog.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  await page.getByText(/Simulated reply as @bbqpitmap|Published as @bbqpitmap/).waitFor()
  const mention = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Thanks for the pit tip')
  })
  assert.equal(mention.status, 'posted')
  console.log('Passed demo direct-success reply without contacting X')

  await page.locator('.snippet').filter({ hasText: 'Reply about weekend hours' }).click()
  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  const opened = context.waitForEvent('page', { timeout: 15000 })
  await dialog.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  const xpage = await opened
  await xpage.waitForURL(origin + '/x-sim*', { timeout: 10000 })
  await xpage.getByText(/Switch to @bbqpitmap/).waitFor()
  const blocked = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Reply about weekend hours')
  })
  assert.equal(blocked.status, 'replying')
  assert.equal(blocked.postedAt, null)
  await xpage.getByTestId('SideNav_AccountSwitcher_Button').click()
  await xpage.getByRole('button', { name: /BBQ Pit Map @bbqpitmap/ }).click()
  await xpage.waitForURL(origin + '/x-sim/intent*', { timeout: 10000 })
  assert.equal(
    await xpage.locator('#reply').inputValue(),
    'Saturday hours are 11 to 9. The trailer by the river is the one with the blue awning.',
  )
  await xpage.getByText(/composer may hide the account switcher/).waitFor()
  const still = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.title === 'Reply about weekend hours')
  })
  assert.equal(still.status, 'replying')
  await xpage.evaluate(() => {
    sessionStorage.setItem('x-sim-account', '@otherpit')
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<button type="button" data-testid="SideNav_AccountSwitcher_Button">@otherpit · Account</button>',
    )
    window.dispatchEvent(new Event('x-sim-account'))
  })
  await xpage.getByText(/The active account changed/).waitFor()
  await xpage.evaluate(() => {
    sessionStorage.setItem('x-sim-account', '@bbqpitmap')
    document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]').textContent =
      '@bbqpitmap · Account'
    window.dispatchEvent(new Event('x-sim-account'))
  })
  await xpage.getByRole('button', { name: 'Reply', exact: true }).click()
  await xpage.waitForURL(origin + '/x-sim/i/status/42424202*', { timeout: 10000 })
  await page.waitForFunction(() =>
    fetch('/api/state')
      .then((r) => r.json())
      .then(
        (state) => state.drafts.find((d) => d.title === 'Reply about weekend hours')?.status === 'posted',
      ),
  )
  console.log(
    'Passed blocked reply, hidden switcher, account-change warning, conversation return and detection',
  )

  const extra = await page.evaluate(async () => {
    const state = await fetch('/api/state').then((r) => r.json())
    const accountId = state.accounts.find((a) => a.handle === '@bbqpitmap').id
    const created = await fetch('/api/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-postdesk': 'owner' },
      body: JSON.stringify({
        data: {
          title: 'Existing reply check',
          targets: [
            {
              accountId,
              replyTo: '42424202',
              replyPreview: {
                id: '42424202',
                handle: '@weekendcook',
                name: 'Weekend Cook',
                text: 'Anyone know a good Saturday barbecue spot nearby?',
              },
              posts: [
                {
                  text: 'Saturday hours are 11 to 9. The trailer by the river is the one with the blue awning.',
                },
              ],
            },
          ],
        },
      }),
    }).then((r) => r.json())
    return created
  })
  await page.goto(origin + '/x-sim/i/status/42424202?existing=1')
  await page.goto(origin)
  await page.getByRole('button', { name: 'Write', exact: true }).click()
  await page.locator('.snippet').filter({ hasText: 'Existing reply check' }).click()
  await page.getByRole('button', { name: 'Send as @bbqpitmap', exact: true }).click()
  const again = context.waitForEvent('page', { timeout: 15000 })
  await page
    .locator('dialog[open]')
    .getByRole('button', { name: 'Send as @bbqpitmap', exact: true })
    .click()
  const xpage2 = await again
  await xpage2.getByText(/Switch to @bbqpitmap/).waitFor()
  await xpage2.getByTestId('SideNav_AccountSwitcher_Button').click()
  await xpage2.getByRole('button', { name: /BBQ Pit Map @bbqpitmap/ }).click()
  await xpage2.waitForURL(origin + '/x-sim/intent*', { timeout: 10000 })
  await page.waitForTimeout(1500)
  const untouched = await page.evaluate(async (id) => {
    const state = await fetch('/api/state').then((r) => r.json())
    return state.drafts.find((d) => d.id === id)
  }, extra.id)
  assert.equal(untouched.status, 'replying')
  await page.getByLabel('Published reply URL').fill('https://x.com/bbqpitmap/status/777001')
  await page.getByRole('button', { name: 'Mark posted', exact: true }).click()
  await page.waitForFunction(
    (id) =>
      fetch('/api/state')
        .then((r) => r.json())
        .then((state) => state.drafts.find((d) => d.id === id)?.status === 'posted'),
    extra.id,
  )
  console.log('Passed pre-existing reply ignored and manual confirmation')
} finally {
  await context?.close()
  if (service.exitCode === null && service.signalCode === null) {
    const stopped = once(service, 'exit')
    service.kill()
    await stopped
  }
  rmSync(folder, { recursive: true, force: true })
  rmSync(profile, { recursive: true, force: true })
}
