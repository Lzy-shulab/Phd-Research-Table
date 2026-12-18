import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

const site = await preview({
  configFile: 'vite.mobile.config.ts',
  build: { outDir: resolve(process.env.MOBILE_DIST ?? 'out-mobile') },
  preview: { host: '127.0.0.1', port: 5191, strictPort: false }
})
const target = resolve(process.env.ENGLISH_OUTPUT ?? 'test-results/english')
mkdirSync(target, { recursive: true })
const lex = new Map(
  JSON.parse(readFileSync('src/english/cet6.json', 'utf8')).map((row) => [row[0], row[2]])
)
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
const context = await browser.newContext({
  isMobile: true,
  hasTouch: true,
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 1
})
const id = randomUUID()
let external = 0
const page = await context.newPage()
page.setDefaultTimeout(6000)
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
await context.route('**/*', (route) => {
  if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue()
  external++
  return route.abort()
})
await page.addInitScript(
  (userId) =>
    localStorage.setItem(
      'CapacitorStorage.research-mobile-account',
      JSON.stringify({ id: userId, email: 'english@example.test' })
    ),
  id
)
const room = page.getByRole('dialog', { name: '英语学习' })
const click = (name) => room.getByRole('button', { name, exact: true }).click()
const open = async () => {
  await page.getByRole('button', { name: '英语学习', exact: true }).click()
  await room.waitFor()
  await room.getByRole('button', { name: '和小研玩一下' }).tap()
  await room.locator('.light-orb[data-mood="smile"]').waitFor()
}
const saved = () =>
  page.evaluate(
    (userId) =>
      JSON.parse(localStorage.getItem('CapacitorStorage.research-mobile-data-' + userId)).records[
        'english:cet6'
      ],
    id
  )
const shot = async (name) => {
  await page.waitForTimeout(245)
  const overflow = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.en-scroll,.en-room,.en-answers,.en-top'))
      .filter((n) => n.scrollWidth > n.clientWidth + 1)
      .map((n) => n.className)
  )
  assert.deepEqual(overflow, [])
  await page.screenshot({ path: resolve(target, name + '.png'), animations: 'disabled' })
}
const modes = async (name) => {
  await shot(name)
  await page.emulateMedia({ colorScheme: 'dark' })
  await shot(name + '-dark')
  await page.emulateMedia({ colorScheme: 'light' })
}
const token = async () => {
  const word = await room.locator('.en-term').innerText()
  const sense = (await room.locator('.en-paper-top').innerText()).match(/词义 (\d+)\//)
  assert.ok(sense)
  return [word, Number(sense[1]) - 1]
}
const choose = async (right = true, keyboard = false) => {
  const [word, index] = await token()
  const answer = lex.get(word)[index][1]
  const opts = room.locator('.en-answers button')
  const labels = await opts.locator('span:nth-child(2)').allTextContents()
  assert.equal(new Set(labels).size, 4)
  const at = labels.findIndex((x) => (right ? x === answer : x !== answer))
  assert.ok(at >= 0)
  if (keyboard) await page.keyboard.press(String(at + 1))
  else await opts.nth(at).click()
  await room.locator('.en-follow').waitFor()
  assert.equal(await room.locator('[data-mark=right] span:nth-child(2)').innerText(), answer)
}
const advance = async () => {
  await room.locator('.en-follow .en-primary').click()
  await room.locator('.en-follow').waitFor({ state: 'hidden' })
}
try {
  await page.goto(site.resolvedUrls.local[0])
  await page.getByRole('button', { name: '英语学习', exact: true }).waitFor()
  await shot('schedule')
  await open()
  await modes('today')
  await click('加词')
  await click('+5')
  await shot('extra')
  await click('确认加词')
  assert.equal((await saved()).plan.ids.length, 15)
  await click('每日目标 10 词')
  await room.getByLabel('每日新词数').fill('2')
  await click('保存目标')
  await click('开始学习')
  await modes('question')
  await click('跳过此词')
  await room.locator('.en-undo').waitFor()
  assert.equal((await saved()).words.address.skipped, true)
  assert.equal((await saved()).plan.ids.length, 2)
  await click('撤销')
  assert.deepEqual(await token(), ['address', 0])
  await choose(false)
  await shot('wrong')
  await advance()
  assert.deepEqual(await token(), ['novel', 0])
  await click('关闭英语学习')
  await page.reload()
  await open()
  await click('继续第 1 轮')
  assert.deepEqual(await token(), ['novel', 0])
  await choose(true, true)
  await advance()
  await shot('round')
  await click('开始下一轮')
  assert.deepEqual(await token(), ['address', 0])
  await choose()
  await advance()
  assert.deepEqual(await token(), ['novel', 1])
  await choose()
  await advance()
  for (let i = 1; i <= 2; i++) {
    await click('开始下一轮')
    assert.deepEqual(await token(), ['address', i])
    await choose()
    await advance()
  }
  await click('进入单词考试')
  await modes('exam')
  await click('开始考试')
  for (let pass = 0; pass < 3; pass++) {
    if (pass) await click('继续下一遍')
    const questions = new Set()
    for (let n = 0; n < 5; n++) {
      const label = (await token()).join(':')
      assert.ok(!questions.has(label))
      questions.add(label)
      if (pass === 1 && !n) await modes('testing')
      await choose(true)
      await advance()
    }
  }
  await room.getByText('本组考试通过', { exact: true }).waitFor()
  await shot('passed')
  const result = await saved()
  assert.deepEqual(result.words.address.hits, [3, 3, 3])
  assert.deepEqual(result.words.novel.hits, [3, 3])
  assert.ok(result.words.address.due)
  await room.locator('.en-summary .en-secondary').click()
  await click('词库')
  await room.getByLabel('搜索单词或中文').fill('address')
  await click('查看 address')
  await modes('detail')
  await click('返回上一级')
  await room.getByLabel('搜索单词或中文').fill('处理')
  assert.ok(await room.getByRole('button', { name: '查看 address', exact: true }).count())
  await room.getByLabel('搜索单词或中文').fill('scale')
  await click('查看 scale')
  await click('跳过此词')
  await room.getByLabel('搜索单词或中文').fill('')
  await click('已跳过')
  await click('查看 scale')
  await click('恢复学习')
  await click('全部')
  await modes('catalog')
  await click('学习记录')
  await shot('history')
  await page.keyboard.press('Escape')
  await click('今日学习')
  await page.setViewportSize({ width: 320, height: 640 })
  await shot('today-320')
  await click('加词')
  await click('确认加词')
  await room.locator('.en-primary').first().click()
  await room.getByText('第 1 轮', { exact: true }).waitFor()
  await shot('practice-320')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await room.waitFor({ state: 'hidden' })
  assert.equal(external, 0)
  assert.deepEqual(errors, [])
  console.log(
    'English UI passed: extra quota, skip/refill/undo, missed senses, reload, 3 complete exam passes, definition search, restoration, history, narrow screens and zero automatic requests.'
  )
} catch (e) {
  await page.screenshot({ path: resolve(target, 'failed.png') })
  console.log('Page errors', errors)
  throw e
} finally {
  await browser.close()
  await site.close()
}
