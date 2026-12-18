import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const output = resolve('test-results/frost-motion', String(Date.now()))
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
const titles = [
  'Understanding Spatial and Spectral Patterns in Pigment Maps',
  '壁画图像的颜色复原与颜料识别',
  'A Study of Visual Attention in Natural Scenes',
  'Self-Supervised Representation Learning',
  'Learning to Match Across Scales',
  'Image Formation in Low Light',
  'Deep Spatial Features for Multispectral Image Analysis'
]
const arrival = (title) =>
  wait((t) => {
    const front = document.querySelector('.fan-slot[data-side="front"]')
    if (!front || front.querySelector('.issue-title').textContent !== t) return false
    const m = new DOMMatrixReadOnly(getComputedStyle(front).transform)
    return Math.abs(m.a - 1) < 0.001 && Math.abs(m.e) < 0.1
  }, title)

// Track the very same poster across the arc, even when the active one changes.
async function trace(mode, name, action) {
  const folder = join(output, mode, name)
  const clip = { x: 285, y: 208, width: 1120, height: 588 }
  const shot = (n) =>
    capture && page.screenshot({ clip, path: join(folder, n + '.png'), scale: 'css' })
  if (capture) mkdirSync(folder, { recursive: true })
  if (name !== 'open') await shot(0)
  await page.evaluate((title) => {
    const record = { samples: [], start: 0 }
    window.fanTrace = record
    const tick = () => {
      if (window.fanTrace !== record) return
      const slots = [...document.querySelectorAll('.fan-slot')]
      const slot = slots.find((node) => node.querySelector('.issue-title')?.textContent === title)
      if (slot) {
        const now = performance.now()
        record.start ||= now
        const m = new DOMMatrixReadOnly(getComputedStyle(slot).transform)
        const round = (v) => Math.round(v * 1000) / 1000
        record.samples.push([
          Math.round(now - record.start),
          round(m.e),
          round(m.f),
          round((Math.atan2(m.b, m.a) * 180) / Math.PI),
          round(Math.hypot(m.a, m.b))
        ])
      }
      if (record.samples.at(-1)?.[0] >= 950) return
      requestAnimationFrame(tick)
    }
    tick()
  }, titles[0])
  await action()
  if (name === 'open') await wait(() => window.fanTrace.start)
  const start = performance.now()
  if (capture) {
    for (const [n, elapsed] of (name === 'open'
      ? [0, 95, 170, 240, 385, 730]
      : [0, 45, 105, 210, 580]
    ).entries()) {
      await page.waitForTimeout(Math.max(0, elapsed - (performance.now() - start)))
      await shot(name === 'open' ? n : n + 1)
    }
  }
  await wait(() => window.fanTrace.samples.at(-1)?.[0] >= 900)
  const samples = await page.evaluate(() => window.fanTrace.samples)
  if (capture)
    writeFileSync(
      join(folder, 'motion.json'),
      JSON.stringify({
        mode,
        name,
        columns: ['ms', 'x', 'y', 'angle', 'scale'],
        samples
      })
    )
  const positions = new Set(samples.map((row) => (name === 'open' ? row[4] : Math.round(row[1]))))
    .size
  const last = samples.at(-1)
  assert.ok(mode === 'full' ? positions > 3 : positions <= 2, name + ' positions ' + positions)
  assert.ok(
    Math.abs(last[3] - (name === 'forward' ? -20 : 0)) < 0.05 && Math.abs(last[4] - 1) < 0.001
  )
  if (name !== 'open') assert.ok(Math.abs(samples[0][1] - last[1]) > 240)
  console.log('PASS', mode, name, positions, 'positions')
}

try {
  console.log(output)
  await page.locator('.planner-workspace').waitFor()
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), env.WORKBENCH_DATA_DIR)
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(1440, 900)
    win.webContents.setBackgroundThrottling(false)
    win.showInactive()
  })
  await page.evaluate(async (titles) => {
    const b = window.workbench
    for (const [i, title] of titles.entries()) {
      const result = await b.createPublication(null, {
        title,
        journal: ['Pattern Recognition', '中国图象图形学报', 'Journal of Vision'][i % 3],
        publishedDate: String(2026 - i) + '-05-14',
        authors: 'J. Li, Y. Chen, M. Wang',
        doi: '',
        notes: '',
        casPartition: '',
        jcrQuartile: '',
        honors: []
      })
      if (!result.ok) throw new Error(result.error.message)
    }
    await b.createFolder({ name: '视觉研究', parentId: null })
  }, titles)
  await page.reload()
  const form = page.locator('.quick-capture')
  for (const mode of ['full', 'reduced']) {
    await form.waitFor()
    assert.ok((await page.evaluate((mode) => window.workbench.setMotionPreference(mode), mode)).ok)
    await wait((mode) => document.documentElement.dataset.motion === mode, mode)
    await page.waitForTimeout(450)
    const rect = await form.boundingBox()
    for (const offset of [100, 420]) {
      const x = Math.round(rect.x + offset),
        y = Math.round(rect.y + 10)
      await page.mouse.move(x, y)
      if (mode === 'full')
        await wait(
          ([x, y]) => {
            const node = document.querySelector('.quick-capture > .surface-light[data-lit]')
            if (!node || node.contains(document.elementFromPoint(x, y))) return false
            const bounds = node.querySelector('i').getBoundingClientRect()
            return (
              Math.abs(bounds.x + bounds.width / 2 - x) < 2 &&
              Math.abs(bounds.y + bounds.height / 2 - y) < 2
            )
          },
          [x, y]
        )
    }
    await page.waitForTimeout(160)
    assert.equal(await page.locator('.surface-light').count(), mode === 'full' ? 1 : 0)
    if (capture) await page.screenshot({ path: join(output, mode + '-light.png'), scale: 'css' })
    await form.locator(':scope > input').focus()
    const glint = await form.evaluate((node) => getComputedStyle(node, '::after').animationName)
    assert.equal(glint === 'capture-glint', mode === 'full')
    await page.keyboard.press('Tab')
    await wait(() => !document.querySelector('.surface-light'))
    await nav('literature')
    await page.locator('.library-nav .sidebar-link').filter({ hasText: '全部文献' }).click()
    const folder = page.locator('.folder-name[title="视觉研究"]')
    await folder.hover()
    await page.waitForTimeout(285)
    const leaf = folder.locator('.folio-sheet')
    assert.equal(
      (await leaf.evaluate((node) => getComputedStyle(node).transform)) === 'none',
      mode === 'reduced'
    )
    await folder.click()
    assert.equal(await folder.getAttribute('aria-current'), 'page')
    if (capture) await page.screenshot({ path: join(output, mode + '-folder.png'), scale: 'css' })
    console.log('PASS', mode, 'spotlight, focus, keyboard dismissal and folder')
    await trace(mode, 'open', () => nav('outputs'))
    await arrival(titles[0])
    const fan = page.locator('.fan-stage')
    const area = await fan.boundingBox()
    await page.mouse.move(Math.round(area.x + area.width / 2), Math.round(area.y + 120))
    await trace(mode, 'forward', () => page.mouse.wheel(0, 120))
    await arrival(titles[1])
    await trace(mode, 'return', () => page.mouse.wheel(0, -120))
    await arrival(titles[0])
    const top = () =>
      page.locator('.outputs-workspace .library-scroll').evaluate((node) => node.scrollTop)
    assert.equal(await top(), 0)
    await page.mouse.move(area.x + area.width * 0.34, area.y + 25)
    await page.mouse.wheel(0, 120)
    await wait(() => document.querySelector('.outputs-workspace .library-scroll').scrollTop > 0)
    await arrival(titles[0])
    console.log('PASS', mode, 'gaps leave vertical scrolling to the index')
    if (mode === 'full') await nav('planner')
  }
  // Read the actual layered surfaces, including native selects whose
  // disclosure arrow is supplied by background-image.
  const dockFilter = () =>
    page.locator('.dock').evaluate((dock) => getComputedStyle(dock).backdropFilter)
  const media = await page.context().newCDPSession(page)
  const transparency = (value) =>
    media.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-transparency', value },
        { name: 'prefers-contrast', value: 'no-preference' },
        { name: 'forced-colors', value: 'none' }
      ]
    })
  await transparency('no-preference')
  for (const theme of ['light', 'dark', 'light']) {
    await page
      .getByRole('button', { name: theme === 'light' ? '浅色模式' : '深色模式', exact: true })
      .click()
    await wait((value) => document.documentElement.dataset.theme === value, theme)
    assert.equal((await dockFilter()).includes('day-dock-lens'), theme === 'light')
    const sort = page.getByLabel('科研成果排序', { exact: true })
    assert.match(await sort.evaluate((node) => getComputedStyle(node).backgroundImage), /url\(/)
    assert.equal(await sort.inputValue(), 'newest')
  }
  await transparency('reduce')
  assert.equal(await dockFilter(), 'none')
  assert.equal(
    await page.locator('.workspace-frame').evaluate((el) => getComputedStyle(el).backdropFilter),
    'none'
  )
  await media.detach()
  console.log('PASS theme round-trip, glass rim, visible sorting arrow and reduced transparency')
  assert.deepEqual(errors, [])
} catch (error) {
  await page.screenshot({ path: join(output, 'issue.png'), scale: 'css' })
  throw error
} finally {
  await app.close()
}
