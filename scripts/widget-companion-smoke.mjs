import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'
import { openShortcut } from './desktop-rail-helpers.mjs'

const output = resolve('test-results/widget-companion', String(Date.now()))
mkdirSync(output, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: join(output, 'profile') }
for (const name of ['GPU_AUTO', 'CODEX_AUTO', 'ARXIV_AUTO', 'METADATA_AUTO', 'NOTIFICATIONS', 'ENCOURAGEMENT_AUTO'])
  env['WORKBENCH_DISABLE_' + name] = '1'
delete env.WORKBENCH_DISABLE_WIDGET_AUTO
delete env.ELECTRON_RUN_AS_NODE
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(exe ? { executablePath: resolve(exe), args: [], env } : { args: ['.'], env })
app.context().setDefaultTimeout(10000)
const errors = []
app.context().on('weberror', (event) => errors.push(event.error().message))
const toy = (scope) => scope.getByRole('button', { name: '和小研玩一下' })
async function check(scope) {
  const button = toy(scope)
  await button.click()
  await button.locator('.light-orb[data-mood="smile"]').waitFor()
  assert.ok(await button.evaluate((btn) => {
    const rect = btn.getBoundingClientRect()
    const face = btn.querySelector('.orb-face').getBoundingClientRect()
    const others = [...btn.parentElement.children].filter((el) => el !== btn)
    return face.width > rect.width * 0.65 && rect.left > 0 && rect.right < innerWidth &&
      others.every((el) => {
        const box = el.getBoundingClientRect()
        return box.right <= rect.left || box.left >= rect.right
      })
  }))
}
try {
  const rail = await app.firstWindow()
  await rail.locator('#workbench .light-orb').waitFor()
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), env.WORKBENCH_DATA_DIR)
  await rail.locator('#workbench').screenshot({ path: join(output, 'launcher.png') })
  const next = app.waitForEvent('window')
  await openShortcut(rail, '打卡记录')
  const panel = await next
  for (const id of ['checkin', 'tasks', 'submissions', 'gpu', 'codex', 'more', 'reading']) {
    if (id !== 'checkin') {
      const result = await rail.evaluate((name) => window.workbench.openDesktopPanel(name), id)
      assert.ok(result.ok)
    }
    const header = panel.locator('[data-desktop-page="' + id + '"] .desktop-header')
    await header.waitFor()
    await check(header)
    assert.equal(await toy(panel).count(), 1)
    if (id === 'checkin') {
      await panel.screenshot({ path: join(output, 'checkin.png') })
      await panel.getByRole('button', { name: '查看本周打卡' }).click()
      await check(panel.getByRole('dialog').locator('> header'))
      await panel.screenshot({ path: join(output, 'week.png'), animations: 'disabled' })
      await panel.keyboard.press('Escape')
      await panel.getByRole('dialog').waitFor({ state: 'detached' })
      await toy(header).waitFor()
    }
    console.log('PASS', id)
  }
  const imported = await panel.evaluate((path) => window.workbench.importDesktopPapers([path], null),
    resolve('tests/fixtures/translation-check.pdf'))
  assert.ok(imported.ok)
  const opened = app.waitForEvent('window')
  await panel.getByRole('button', { name: 'translation-check', exact: true }).click()
  const reader = await opened
  await reader.locator('.pdf-page[data-rendered="true"]').waitFor()
  await check(reader.locator('.reader-toolbar'))
  await reader.locator('.reader-toolbar').screenshot({ path: join(output, 'reader.png') })
  assert.ok((await reader.evaluate(() => window.workbench.setMotionPreference('reduced'))).ok)
  await rail.locator('.light-orb[data-still="true"]').waitFor()
  await toy(panel).locator('.light-orb[data-still="true"]').waitFor()
  await toy(reader).press('Space')
  await reader.locator('.light-orb[data-mood="wink"]').waitFor()
  assert.equal(await reader.locator('.orb-echo').count(), 0)
  const closed = reader.waitForEvent('close')
  await reader.getByRole('button', { name: '关闭对话框', exact: true }).click()
  await closed
  const chatWindow = app.waitForEvent('window')
  await toy(panel).click({ clickCount: 3, delay: 75 })
  const chat = await chatWindow
  await chat.getByRole('heading', { name: '小研 AI', exact: true }).waitFor()
  await chat.getByLabel('发给小研的消息').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS launcher, sheet, motion preference, PDF reader', output)
} finally {
  await app.close()
}
