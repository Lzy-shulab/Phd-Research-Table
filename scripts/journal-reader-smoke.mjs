import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { createServer } from 'node:http'
import { article, pastedText, reply, findReader } from './journal-fixture.mjs'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const output = resolve('test-results/journal-reader', String(Date.now()))
const executablePath = process.env.WORKBENCH_TEST_EXECUTABLE
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(output, 'isolated-data'),
  WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1'
}
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(output, { recursive: true })
console.log(output)
const app = await electron.launch(
  executablePath
    ? { executablePath: resolve(executablePath), args: ['--workbench'], env }
    : { args: ['.', '--workbench'], env }
)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.setDefaultTimeout(9000)
const click = (name, host = page) => host.getByRole('button', { name, exact: true }).click()
const calls = []
const another = {
  title: 'Land cover change',
  journal: 'Remote Sensing Reviews',
  manuscriptId: 'RSR-009',
  revisionDueDate: null,
  stages: [{ name: 'Checking files', occurredOn: null }]
}
const server = createServer(async (req, res) => {
  let text = ''
  for await (const part of req) text += part
  const body = JSON.parse(text)
  const input = JSON.parse(body.messages.at(-1).content)
  calls.push(input.pageText)
  const choices = input.pageText.includes(another.manuscriptId)
    ? [another, article]
    : [{ ...article, stages: article.stages.slice(-1) }]
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(reply(choices)))
})
const invoke = async (method, ...args) => {
  const result = await page.evaluate(
    ([name, args]) => window.workbench[name](...args),
    [method, args]
  )
  assert.ok(result.ok, result.error?.message)
  return result.data
}
const records = async () => (await invoke('submissionsSnapshot')).submissions
let reader
const shot = async (name) => {
  await reader.waitForTimeout(170)
  await reader.screenshot({
    path: join(output, name + '.png'),
    scale: 'css',
    animations: 'disabled'
  })
  const overflow = await reader.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        'body,.verify,.reading-content,.reading-row,.intro,.bar,.review-layout,.review-history'
      )
    )
      .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
      .map((n) => n.className)
  )
  assert.deepEqual(overflow, [])
}
async function openReader(label = 'AI 识别') {
  await click(label)
  const result = await findReader(app)
  result.on('pageerror', (error) => errors.push(error.message))
  return result
}
const countRows = async (n) => {
  await reader.locator('.reading-row').first().waitFor()
  assert.equal(await reader.locator('.reading-row').count(), n)
}
try {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  await page.getByRole('heading', { name: '今日计划', exact: true }).waitFor()
  await app.evaluate(
    ({ app, BrowserWindow }, { article, profile }) => {
      if (app.getPath('userData') !== profile) throw Error('Wrong test profile')
      for (const win of BrowserWindow.getAllWindows()) {
        win.setOpacity(0)
        win.showInactive()
      }
      app.on('browser-window-created', (_, win) => win.setOpacity(0))
      app.on('session-created', (site) => {
        site.protocol.handle('https', (request) => {
          const route = new URL(request.url)
          if (route.hostname !== 'journal.example.test') return new Response('', { status: 404 })
          const rows = article.stages.slice()
          if (globalThis.backfill)
            rows.splice(3, 0, { name: 'Editor assigned', occurredOn: '2026-09-20' })
          const standard = '<html><title>Manuscript tracking</title><body>'
          const stamp = (entry) =>
            '<tr><td>' +
            entry.name +
            '</td><td><time datetime="' +
            entry.occurredOn +
            '">' +
            entry.occurredOn +
            '</time></td></tr>'
          const html =
            route.pathname === '/login'
              ? '<input type="password" value="not-for-model">'
              : route.pathname === '/frame'
                ? '<section>History loaded below the fold</section>'
                : '<dl><dt>Manuscript ID</dt><dd>' +
                  article.manuscriptId +
                  '</dd><dt>Manuscript title</dt><dd>' +
                  article.title +
                  '</dd></dl>' +
                  '<h3>' +
                  article.journal +
                  '</h3><div>Revise by ' +
                  article.revisionDueDate +
                  '</div>' +
                  '<textarea>Not a manuscript note</textarea><input value="not-for-model"><span>person@example.test</span>' +
                  '<a href="https://journal.example.test/?auth=not-for-model">Account</a>' +
                  '<div style="height:5000px"></div><iframe src="/frame"></iframe>' +
                  '<dialog id="history"><h2>Submission history</h2><table><tr><th>Status</th><th>Date</th></tr>' +
                  rows.slice().reverse().map(stamp).join('') +
                  '</table></dialog>'
          return new Response(standard + html + '</body></html>', {
            headers: { 'content-type': 'text/html; charset=utf-8' }
          })
        })
      })
    },
    { article, profile: env.WORKBENCH_DATA_DIR }
  )
  await invoke('saveAssistantSettings', {
    provider: 'custom',
    model: '期刊识别测试',
    baseUrl: 'http://127.0.0.1:' + server.address().port + '/v1'
  })
  await click('论文投稿', page.getByRole('navigation', { name: '科研工作空间' }))
  reader = await openReader()
  await shot('welcome')
  await reader.getByLabel('期刊网址').fill('https://journal.example.test/login')
  await reader.locator('.visit button').click()
  await reader
    .locator('.bar-status')
    .getByText(/展开全部历史/)
    .waitFor()
  await click('AI 识别整页', reader)
  await reader
    .getByRole('alert')
    .getByText(/登录或验证/)
    .or(reader.getByText(/登录或验证/))
    .first()
    .waitFor()
  assert.equal(calls.length, 0)
  await reader
    .getByLabel('期刊网址')
    .fill('https://journal.example.test/article?id=42&token=transient')
  await click('打开', reader)
  await reader.waitForFunction(
    () =>
      document.querySelector('.bar input')?.value ===
        'https://journal.example.test/article?id=42' &&
      !document.querySelector('.bar .primary')?.disabled
  )
  await click('AI 识别整页', reader)
  await countRows(article.stages.length)
  assert.equal(calls.length, 1)
  assert.match(calls[0], /Reviewer invited/)
  assert.match(calls[0], /History loaded below the fold/)
  assert.doesNotMatch(calls[0], /not-for-model|Not a manuscript note|person@example|transient/)
  assert.equal(await reader.getByLabel('论文标题').inputValue(), article.title)
  assert.equal(await reader.getByLabel('期刊或会议').inputValue(), article.journal)
  assert.equal(await reader.getByLabel('返修截止日').inputValue(), article.revisionDueDate)
  assert.deepEqual(
    await reader
      .locator('.reading-row input:not([type])')
      .evaluateAll((all) => all.map((n) => n.value)),
    article.stages.map((s) => s.name)
  )
  await shot('review')
  await reader.getByLabel('进度 3 名称').fill('编辑初审')
  await click('保存投稿', reader)
  await page.getByText(article.title, { exact: true }).first().waitFor()
  const before = (await records())[0]
  assert.equal(before.stages.length, article.stages.length)
  assert.equal(before.stages[2].name, '编辑初审')
  assert.equal((await invoke('refreshSubmissionStatus', before.id)).added, 0)
  await app.evaluate(() => {
    globalThis.backfill = true
  })
  const event = await invoke('refreshSubmissionStatus', before.id)
  assert.equal(event.added, 1)
  assert.equal(event.connection.url, 'https://journal.example.test/article?id=42')
  const after = (await records())[0]
  assert.equal(after.stages[2].name, '编辑初审')
  assert.equal(after.stages[3].name, 'Editor assigned')
  assert.deepEqual(
    after.stages.filter((step) => step.name !== 'Editor assigned').map((step) => step.id),
    before.stages.map((step) => step.id)
  )
  reader = await openReader('识别网页')
  await reader
    .locator('.bar-status')
    .getByText(/展开全部历史/)
    .waitFor()
  await click('AI 识别整页', reader)
  await countRows(after.stages.length)
  await click('合并进度', reader)
  await page.locator('.submission-website[aria-busy=false]').waitFor()
  assert.equal((await records())[0].stages.length, after.stages.length)
  reader = await openReader()
  await click('粘贴全文', reader)
  await reader
    .getByLabel('期刊网页正文')
    .fill(
      [pastedText, another.title, another.journal, another.manuscriptId, 'Checking files'].join(
        '\n'
      )
    )
  await click('AI 识别整页', reader)
  const select = reader.locator('.choose-paper select')
  await select.selectOption('1')
  await click('保存投稿', reader)
  await reader.getByText(/已有这篇稿件/).waitFor()
  await select.selectOption('0')
  await reader.getByText(/没有明确日期/).waitFor()
  await reader.getByLabel('进度 1 日期').fill('2026-11-01')
  await click('补一条', reader)
  await reader.getByLabel('进度 2 名称').fill('Submitted')
  await reader.getByLabel('进度 2 日期').fill('2026-11-01')
  await click('上移进度 2', reader)
  await click('保存投稿', reader)
  await page.getByText(another.title, { exact: true }).first().waitFor()
  assert.equal((await records()).length, 2)
  assert.deepEqual(
    (await records())
      .find((p) => p.manuscriptId === another.manuscriptId)
      .stages.map((s) => s.name),
    ['Submitted', 'Checking files']
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS full manuscript page, offscreen history, frames, repeated status, protected login, edits, repeat refresh, paste, selection and missing dates'
  )
} catch (error) {
  if (reader && !reader.isClosed()) {
    console.log(
      (
        await reader
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(0, 350)
    )
    await reader.screenshot({ path: join(output, 'failed-reader.png') }).catch(() => {})
  }
  console.log(errors)
  throw error
} finally {
  await app.close()
  server.close()
}
