import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const detect = readFileSync(new URL('../extension/detect.js', import.meta.url), 'utf8')
const job = {
  handle: '@bbqpitmap',
  replyTo: '42424202',
  text: 'Saturday hours are 11 to 9. The trailer by the river is the one with the blue awning.',
}
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  headless: true,
})
const page = await browser.newPage()

async function detectOn(html, url, baseline = ['42424202']) {
  await page.goto('data:text/html,' + encodeURIComponent(html))
  await page.addScriptTag({ content: detect })
  return page.evaluate(
    ({ job, url, baseline }) =>
      globalThis.PostdeskDetect.detectPublishedReply(job, document, new URL(url), baseline),
    { job, url, baseline },
  )
}

const conversation = (extra) => `<!doctype html><html><body>
  <article data-testid="tweet"><p data-testid="tweetText">Anyone know a good Saturday barbecue spot nearby?</p>
  <a href="/weekendcook/status/42424202">original</a></article>
  ${extra}
</body></html>`

const article = await detectOn(
  conversation(`<article data-testid="tweet"><strong>@bbqpitmap</strong>
    <p data-testid="tweetText">${job.text}</p>
    <a href="/bbqpitmap/status/555001">reply</a></article>`),
  'https://x.com/i/status/42424202',
)
assert.equal(article?.id, '555001')
assert.equal(article?.source, 'article')

const toast = await detectOn(
  conversation(
    `<div data-testid="toast">Your post was sent. <a href="/bbqpitmap/status/555002">View</a></div>`,
  ),
  'https://x.com/i/status/42424202',
)
assert.equal(toast?.id, '555002')
assert.equal(toast?.source, 'toast')

const status = await detectOn(
  `<article data-testid="tweet"><p data-testid="tweetText">${job.text}</p>
   <a href="/bbqpitmap/status/555003">reply</a></article>`,
  'https://x.com/bbqpitmap/status/555003',
)
assert.equal(status?.id, '555003')
assert.equal(status?.source, 'status')

const preexisting = await detectOn(
  conversation(`<article data-testid="tweet"><strong>@bbqpitmap</strong>
    <p data-testid="tweetText">${job.text}</p>
    <a href="/bbqpitmap/status/11111111">old</a></article>`),
  'https://x.com/i/status/42424202',
  ['42424202', '11111111'],
)
assert.equal(preexisting, null)

const wrongAuthor = await detectOn(
  conversation(
    `<div data-testid="toast">Your post was sent. <a href="/otherpit/status/555004">View</a></div>`,
  ),
  'https://x.com/i/status/42424202',
)
assert.equal(wrongAuthor, null)

await browser.close()
console.log('Passed conversation, toast, status, pre-existing and wrong-author detection')
