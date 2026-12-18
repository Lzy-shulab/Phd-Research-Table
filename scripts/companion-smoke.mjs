import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const output = resolve('test-results/companion', String(Date.now()))
const capture = process.argv.includes('--capture')
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(output, 'profile'),
  WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1'
}
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(output, { recursive: true })
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(
  exe ? { executablePath: exe, args: ['--workbench'], env } : { args: ['.'], env }
)
app.context().setDefaultTimeout(8000)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 6000 })
const nav = (section) => page.locator('.dock-item[data-section="' + section + '"]').click()

const toy = page.getByRole('button', { name: '和小研玩一下' })
const settled = async () =>
  await wait(() => document.querySelector('.pal-button')?.dataset.playing === 'false')
async function setMotion(value) {
  assert.ok((await page.evaluate((level) => window.workbench.setMotionPreference(level), value)).ok)
  await wait((level) => document.documentElement.dataset.motion === level, value)
}
async function resize(width, height) {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const window = BrowserWindow.getAllWindows().find((win) =>
        win.webContents.getURL().includes('index.html')
      )
      window.setContentSize(...size)
      window.webContents.setBackgroundThrottling(false)
      window.showInactive()
    },
    [width, height]
  )
}
async function center() {
  const b = await toy.boundingBox()
  assert.ok(b && b.width > 42 && b.height > 42)
  return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]
}
async function trace(mode, name, action) {
  const dir = join(output, mode, name)
  if (capture) mkdirSync(dir, { recursive: true })
  const [x, y] = await center()
  const clip = { x: x - 250, y: y - 54, width: 500, height: 112 }
  const shot = (n) => page.screenshot({ clip, path: join(dir, n + '.png'), scale: 'css' })
  if (capture) await shot(0)
  await page.evaluate(() => {
    const origin = document.querySelector('.pal-button').getBoundingClientRect()
    const start = performance.now()
    const trace = {
      samples: [],
      columns: ['ms', 'hitX', 'carrierX', 'tokenX', 'tokenY', 'reply', 'running']
    }
    window.companionTrace = trace
    function tick() {
      const ms = Math.round(performance.now() - start)
      const btn = document.querySelector('.pal-button')
      const box = (selector) => btn.querySelector(selector).getBoundingClientRect()
      const token = box(btn.querySelector('.pal-token') ? '.pal-token' : '.orb-sphere')
      const dx = (left) => Math.round(10 * (left - origin.left)) / 10
      trace.samples.push([
        ms,
        dx(btn.getBoundingClientRect().left),
        dx(box('.pal-carriage').left),
        dx(token.left + token.width / 2),
        Math.round(10 * (token.top + token.height / 2 - origin.top)) / 10,
        !!document.querySelector('.pal-reply'),
        btn
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === 'running' && a.animationName !== 'orb-blink').length
      ])
      if (ms < 2370) requestAnimationFrame(tick)
    }
    tick()
  })
  await action()
  const start = performance.now()
  await wait(() => !!document.querySelector('.pal-reply'))
  const bubble = await page.locator('.pal-reply').innerText()
  if (capture) {
    for (const [i, ms] of [0, 130, 290, 430, 560, 715, 850, 1040, 1370, 1920, 2180].entries()) {
      await page.waitForTimeout(Math.max(0, ms - (performance.now() - start)))
      await shot(i + 1)
    }
  }
  await settled()
  await wait(() => window.companionTrace.samples.at(-1)[0] >= 2370)
  const report = await page.evaluate(() => window.companionTrace)
  if (capture)
    writeFileSync(join(dir, 'motion.json'), JSON.stringify({ ...report, name, mode, bubble }))
  const positions = new Set(report.samples.map((s) => Math.round(s[name === 'release' ? 2 : 3])))
    .size
  assert.ok(
    report.samples.every((s) => s[1] === 0),
    'Hit area moved'
  )
  assert.ok(
    Math.abs(report.samples.at(-1)[2]) < 0.5 && report.samples.at(-1)[6] === 0,
    'Motion did not finish'
  )
  if (mode === 'full') assert.ok(positions > 5, 'Missing animation')
  else
    assert.ok(
      positions === 1 && report.samples.every((s) => s[6] === 0),
      'Reduced motion should have static feedback'
    )
  console.log('PASS', mode, name, positions, 'positions, fixed hit area, settled')
}
try {
  console.log(output)
  await toy.waitFor()
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), env.WORKBENCH_DATA_DIR)
  await resize(1440, 900)
  assert.ok((await page.evaluate(() => window.workbench.setAppearance('light'))).ok)
  await setMotion('full')
  await page.waitForTimeout(480)
  assert.equal(
    await page
      .locator('.sidebar-module svg,.sidebar-module .workspace-glyph,.desk-scene,.paper-study')
      .count(),
    0
  )
  const [x, y] = await center()
  const look = async (dx) => {
    await page.mouse.move(x + dx, y)
    await wait((direction) => {
      const face = document.querySelector('.pal-pixels')
      return Math.sign(Number(getComputedStyle(face).getPropertyValue('--gaze-x'))) === direction &&
        !face.getAnimations().some(animation => animation.playState === 'running')
    }, Math.sign(dx))
    return toy.locator('.pal-pixels').evaluate((node) => node.getBoundingClientRect().left)
  }
  assert.ok((await look(75)) - (await look(-75)) > 3)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 93, y, { steps: 5 })
  await page.mouse.move(x - 118, y, { steps: 8 })
  await wait(() => document.querySelector('.pal-button').dataset.tugging === 'true')
  await trace('full', 'release', () => page.mouse.up())
  await toy.focus()
  await page.keyboard.press('Enter')
  await wait(() => !!document.querySelector('.pal-reply'))
  const first = await page.locator('.pal-reply').innerText()
  await page.keyboard.press('Space')
  assert.notEqual(await page.locator('.pal-reply').innerText(), first)
  assert.ok(await toy.evaluate((btn) => btn === document.activeElement))
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y, { steps: 6 })
  await setMotion('reduced')
  await page.mouse.up()
  await wait(
    () =>
      Math.abs(
        new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.pal-carriage')).transform)
          .m41
      ) < 0.1
  )
  console.log('PASS gaze, flick, keyboard and live motion change while dragging')
  await nav('submissions')
  await page.locator('.pal-plane').waitFor()
  for (const mode of ['full', 'reduced']) {
    await setMotion(mode)
    await toy.hover()
    await page.waitForTimeout(620)
    const point = await center()
    await trace(mode, 'flight', () => page.mouse.click(...point))
    if (mode === 'reduced') {
      const [u, v] = await center()
      await page.mouse.move(u, v)
      await page.mouse.down()
      await page.mouse.move(u + 95, v, { steps: 5 })
      const dx = await toy
        .locator('.pal-carriage')
        .evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)
      assert.ok(Math.abs(dx) < 0.1)
      await page.mouse.up()
    }
  }
  await setMotion('full')
  assert.ok((await page.evaluate(() => window.workbench.setAppearance('dark'))).ok)
  assert.ok(
    (await page.evaluate(() => window.workbench.updateInterfacePreferences({ fontSize: 18 }))).ok
  )
  await resize(1100, 700)
  await page.reload()
  await page.locator('.planner-workspace').waitFor()
  await wait(() => document.documentElement.dataset.textSize === '18')
  for (const section of [
    'planner',
    'literature',
    'outputs',
    'submissions',
    'reports',
    'codex',
    'settings'
  ]) {
    if (section !== 'planner') await nav(section)
    await page.locator('.companion-slot[data-desk="' + section + '"]').waitFor()
    await page.waitForTimeout(410)
    assert.equal(await toy.count(), 1)
    assert.equal(await toy.locator('.light-orb:visible').count(), 1, section)
    if (capture) {
      const [cx, cy] = await center()
      await page.screenshot({
        path: join(output, section + '.png'),
        clip: { x: cx - 160, y: cy - 52, width: 320, height: 104 },
        scale: 'css'
      })
    }
    await toy.click()
    assert.notEqual(await toy.locator('.light-orb').getAttribute('data-mood'), 'curious')
    await page.waitForTimeout(section === 'submissions' ? 1110 : 440)
    const result = await toy.evaluate((btn) => {
      const slot = btn.parentElement
      const box = btn.getBoundingClientRect()
      const contact = slot.querySelector('.pal-reply')?.getBoundingClientRect()
      const header = btn.closest('header')
      const overlap = (a, b) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
      const controls = header
        ? [
            ...header.querySelectorAll(
              'button,h1,time,.today-scope-summary,.all-task-counts,.settings-intro'
            )
          ].filter((node) => node !== btn)
        : []
      return {
        fits:
          box.top > 0 &&
          box.bottom < innerHeight &&
          !!contact &&
          contact.left >= 0 &&
          contact.right < innerWidth,
        blocked: controls.some(
          (node) =>
            overlap(contact, node.getBoundingClientRect()) ||
            overlap(box, node.getBoundingClientRect())
        ),
        rootOverflow: document.documentElement.scrollWidth > innerWidth + 1
      }
    })
    assert.deepEqual(
      result,
      { fits: true, blocked: false, rootOverflow: false },
      section + JSON.stringify(result)
    )
  }
  await nav('planner')
  await page.locator('.quick-capture').waitFor()
  assert.equal(await page.locator('.task-row').count(), 0)
  const detail = async (selector) => {
    const surface = page.locator(selector)
    const companion = surface.getByRole('button', { name: '和小研玩一下' })
    await companion.click()
    await companion.locator('.light-orb[data-mood="smile"]').waitFor()
    if (capture) await surface.screenshot({ path: join(output, selector.slice(1) + '.png'), scale: 'css' })
    await page.keyboard.press('Escape')
    await surface.waitFor({ state: 'detached' })
  }
  await page.getByRole('button', { name: '英语学习', exact: true }).click()
  await detail('.en-room')
  await page.evaluate(async (file) => {
    const imported = await window.workbench.importPapers([file], null, false)
    if (!imported.ok) throw Error(imported.error.message)
    const result = await window.workbench.createPublication(null, {
      title: '成果详情互动测试', journal: '测试期刊', authors: '测试作者',
      publishedDate: '2026-01-01', casPartition: '1区', jcrQuartile: 'Q1',
      honors: [], doi: '', notes: ''
    })
    if (!result.ok) throw Error(result.error.message)
  }, resolve('tests/fixtures/translation-check.pdf'))
  await nav('literature')
  await page.locator('.folio-card[aria-current=true]').click()
  await detail('.literature-intro')
  await nav('outputs')
  await page.getByTestId('publication-book').click()
  await detail('.book-detail')
  console.log('PASS English learning, paper introduction and publication details')
  assert.deepEqual(errors, [])
  console.log(
    'PASS all seven workspaces at 1100x700, dark and large type, uninterrupted page switches'
  )
} catch (error) {
  await page.screenshot({ path: join(output, 'issue.png'), scale: 'css' })
  throw error
} finally {
  await app.close()
}
