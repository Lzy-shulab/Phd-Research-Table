import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const root = resolve('test-results/reading-shelf', String(Date.now()))
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(root, 'profile'),
  WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_LEGACY_TRANSLATION_ENGINE: '1'
}
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(root, { recursive: true })
const source = readFileSync('tests/fixtures/translation-check.pdf')
const files = Array.from({ length: 55 }, (_, i) => {
  const path = join(root, 'journal-' + i + '.pdf')
  writeFileSync(path, Buffer.concat([source, Buffer.from('\n% Reading sample ' + i + '\n')]))
  return path
})
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(
  exe ? { executablePath: exe, args: ['--workbench'], env } : { args: ['.'], env }
)
app.context().setDefaultTimeout(9500)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const card = page.locator('.folio-card[aria-current=true]')
const intro = page.locator('.literature-intro')
const reader = page.locator('.reader-dialog')
const button = (name) => page.getByRole('button', { name, exact: true })
const activeId = () => card.evaluate((el) => el.closest('[data-paper-id]').dataset.paperId)
const settle = async () =>
  page.waitForFunction(() => {
    const el = document.querySelector('.folio-slot[data-offset="0"]')
    if (!el || getComputedStyle(el).transform !== 'none') return false
    const box = el.getBoundingClientRect(),
      stage = el.parentElement.getBoundingClientRect()
    return Math.abs(box.x + box.width / 2 - stage.x - stage.width / 2) < 1.1
  })
const step = async (index) => {
  await page.waitForFunction(
    (i) => document.querySelector('.folio-index input')?.value === String(i),
    index
  )
  await settle()
}
const resize = async (width, height) =>
  app.evaluate(
    ({ BrowserWindow }, size) => {
      const w = BrowserWindow.getAllWindows()[0]
      w.setContentSize(...size)
      w.webContents.setBackgroundThrottling(false)
      w.showInactive()
    },
    [width, height]
  )
const mode = async (motion) => {
  assert.ok(
    (await page.evaluate((value) => window.workbench.setMotionPreference(value), motion)).ok
  )
  await page.waitForFunction((value) => document.documentElement.dataset.motion === value, motion)
}
const select = async (n) => {
  await page.locator('.folio-index input').evaluate((slider, number) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(slider, String(number))
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  }, n)
  await step(n)
}
try {
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), env.WORKBENCH_DATA_DIR)
  await page.locator('.planner-workspace').waitFor()
  await resize(1440, 900)
  await page.evaluate(async (files) => {
    const api = window.workbench
    const ok = (r) => {
      if (!r.ok) throw Error(r.error.message)
      return r.data
    }
    ok(await api.importPapers(files.slice(0, 40), null, false))
    ok(await api.importPapers(files.slice(40), null, false))
    for (const [index, item] of ok(await api.librarySnapshot()).papers.entries()) {
      ok(
        await api.updatePaper(item.id, {
          title:
            'Article ' +
            String(index + 1).padStart(2, '0') +
            ' · Learning transferable features in natural images under challenging field conditions',
          authors: 'J. Lee, Y. Shen',
          journal: 'Visual Computing',
          year: '2026'
        })
      )
    }
  }, files)
  await page.reload()
  await mode('full')
  await page.locator('.dock-item[data-section=literature]').click()
  await card.locator('.pdf-cover img').waitFor()
  await step(2)
  assert.ok((await page.locator('.folio-slot').count()) <= 7)
  await page.locator('.folio-slot[data-offset="1"] button').click()
  await step(3)
  assert.equal(await intro.count(), 0)
  await card.focus()
  await page.keyboard.press('Home')
  await step(1)
  assert.equal(await button('上一篇文献').isDisabled(), true)
  const rect = await card.boundingBox()
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + rect.width * 0.66, y, { steps: 9 })
  await page.waitForTimeout(80)
  const pull = (await card.boundingBox()).x - rect.x
  assert.ok(pull > 5 && pull < rect.width * 0.25, 'edge resistance ' + pull)
  await page.mouse.up()
  await step(1)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - rect.width * 0.83, y, { steps: 16 })
  await page.waitForTimeout(110)
  await page.mouse.up()
  await step(2)
  assert.equal(await intro.count(), 0)
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, 100)
  await step(3)
  await page.mouse.wheel(-150, 0)
  await step(2)
  await card.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await step(3)
  await page.keyboard.press('End')
  await step(55)
  // A superseded spring used to repaint the old paper on the next frame.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await page.locator('.folio-index input').inputValue(), '55')
  assert.equal(await button('下一篇文献').isDisabled(), true)
  await select(25)
  const selected = await activeId()
  assert.equal(await page.locator('.folio-slot').count(), 7)
  await button('列表').click()
  await page.locator('.paper-compact-list').waitFor()
  await button('卡片').click()
  await card.waitFor()
  assert.equal(await activeId(), selected)
  console.log(
    'PASS bounded shelf, side selection, drag, wheel, trackpad, keyboard, scrubber and list anchor'
  )
  for (const motion of ['full', 'reduced']) {
    await mode(motion)
    await card.click()
    await intro.waitFor()
    assert.equal(await reader.count(), 0)
    assert.equal(
      await intro.locator('.intro-title').textContent(),
      await card.locator('.folio-title').textContent()
    )
    await intro.locator('.intro-abstract').waitFor()
    assert.equal(await page.locator('.paper-overview-dialog').count(), 0)
    assert.equal(
      await page.evaluate(() => document.activeElement.classList.contains('intro-read')),
      true
    )
    if (motion === 'reduced') {
      const moving = await intro.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === 'running' && a.effect.getTiming().duration > 100)
          .map((a) => a.animationName)
      )
      assert.deepEqual(moving, [])
    }
    await page.keyboard.press('Enter')
    await reader.locator('.pdf-page[data-rendered=true] canvas').waitFor()
    if (motion === 'reduced') await page.keyboard.press('Escape')
    else await reader.locator('.reader-back-button').click()
    await reader.waitFor({ state: 'detached' })
    await intro.waitFor()
    await page.keyboard.press('Escape')
    await intro.waitFor({ state: 'detached' })
    await page.waitForFunction(() =>
      document.activeElement?.matches('.folio-card[aria-current=true]')
    )
    assert.equal(await activeId(), selected)
    console.log(
      'PASS ' +
        motion +
        ' cover, local introduction, explicit reader entry, back, focus and position'
    )
  }
  await button('编辑').click()
  await page.locator('[role=dialog]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[role=dialog]').waitFor({ state: 'detached' })
  await resize(1100, 700)
  await page.evaluate(async () => {
    await window.workbench.setAppearance('dark')
    await window.workbench.updateInterfacePreferences({ fontSize: 18 })
  })
  const input = page.getByLabel('搜索文献', { exact: true })
  await input.fill('Article 32')
  await page.locator('.folio-carousel[data-count="1"]').waitFor()
  assert.equal(await page.locator('.folio-slot').count(), 1)
  await button('查看介绍').click()
  await intro.waitFor()
  const fits = await intro.evaluate((el) =>
    [el, ...el.querySelectorAll('.intro-content,.intro-actions,.intro-scroll')].every(
      (p) => p.scrollWidth <= p.clientWidth + 1
    )
  )
  assert.ok(fits)
  await page.locator('.intro-close').click()
  await intro.waitFor({ state: 'detached' })
  await input.fill('not-a-real-paper')
  await page.locator('.library-empty').waitFor()
  await button('清除筛选').click()
  await card.waitFor()
  await button('全文翻译').click()
  await page.getByRole('heading', { name: '文献翻译设置', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS edit, filtering, dark 18px, single and empty shelf, translation setup')
} catch (error) {
  console.error(root, errors)
  await page.screenshot({ path: join(root, 'issue.png') }).catch(() => {})
  throw error
} finally {
  await app.close()
}
