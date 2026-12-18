// Use Electron's actual OS setting here. Playwright's default media override
// can otherwise make a machine with Windows animation disabled look animated.
import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const option = key => process.argv.find(s => s.startsWith('--' + key + '='))?.slice(key.length + 3)
const exe = option('executable') || process.env.WORKBENCH_TEST_EXECUTABLE
const output = resolve(option('output') || 'test-results/motion-preference', String(Date.now()))
const profile = join(output, 'profile')
mkdirSync(profile, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: profile, WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1', WORKBENCH_DISABLE_ARXIV_AUTO: '1', WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1', WORKBENCH_DISABLE_NOTIFICATIONS: '1' }
delete env.WORKBENCH_DISABLE_WIDGET_AUTO
delete env.ELECTRON_RUN_AS_NODE
const errors = []
let app
const launch = async () => {
  app = await electron.launch(exe ? { executablePath: resolve(exe), args: [], env } : { args: ['.'], env })
  app.context().setDefaultTimeout(12000)
  const isolated = await app.evaluate(({ app }) => app.getPath('userData'))
  assert.equal(resolve(isolated), profile)
}
const getPage = async kind => {
  for (let attempt = 0; attempt < 120; attempt++) {
    const p = app.windows().find(w => w.url().includes(kind + '.html'))
    if (p) {
      p.on('pageerror', e => errors.push(String(e)))
      await p.emulateMedia({ reducedMotion: null })
      return p
    }
    await new Promise(resolve => setTimeout(resolve, 75))
  }
  throw Error('Missing ' + kind)
}
const mode = (p, value) => p.waitForFunction(v => document.documentElement.dataset.motion === v, value)
const button = (p, name) => p.getByRole('button', { name, exact: true })
const ok = result => { assert.ok(result.ok, result.error?.message); return result.data }

// Measure intermediate positions on actual animation frames. Sampling starts
// before input, so a one-frame jump won't pass as a successful transition.
async function sample(page, selectors, action, label, reduced = false) {
  await page.evaluate(selectors => {
    const start = performance.now()
    window.probe = new Promise(resolve => {
      const frames = []
      function measure() {
        const ms = performance.now() - start
        frames.push([Math.round(ms), ...selectors.map(([selector, key]) => {
          const el = document.querySelector(selector)
          if (!el) return null
          const value = key === 'opacity' ? Number(getComputedStyle(el).opacity) : el.getBoundingClientRect()[key]
          return Math.round(value * 100) / 100
        })])
        if (ms < 670) requestAnimationFrame(measure)
        else resolve(frames)
      }
      measure()
    })
  }, selectors)
  await action()
  const frames = await page.evaluate(() => window.probe)
  const changes = selectors.map(([, key], index) => {
    const values = frames.map(row => row[index + 1]).filter(n => n !== null)
    assert.ok(values.length, label + ': target was never rendered')
    return new Set(key === 'opacity' ? values.filter(n => n > 0 && n < 1) : values).size
  })
  console.log(label, 'distinct samples', changes.join(', '), 'frames', frames.length)
  if (reduced) assert.ok(changes.every(n => n <= 2), label + ': unexpected motion')
  else assert.ok(changes.every(n => n >= 3), label + ': too few intermediate positions')
}
const expand = async rail => {
  await rail.mouse.move(1, 1)
  await rail.locator('#workbench').hover()
  await rail.waitForFunction(() => document.documentElement.dataset.dialOpen === 'true')
}
const spin = (rail, reduced) => sample(rail, [['#shortcut-tasks', 'top']], () => rail.mouse.wheel(0, 110),
  reduced ? 'reduced wheel' : 'wheel', reduced)
const leave = async rail => {
  await rail.mouse.move(1, 1)
  await rail.waitForFunction(() => !document.documentElement.dataset.dialOpen)
  await rail.waitForTimeout(300)
}
const open = async (rail, panel) => ok(await rail.evaluate(kind => window.workbench.openDesktopPanel(kind), panel))
try {
  await launch()
  const rail = await getPage('rail')
  await rail.locator('#workbench').waitFor()
  const os = await app.evaluate(({ systemPreferences }) => systemPreferences.getAnimationSettings().prefersReducedMotion)
  const system = os ? 'reduced' : 'full'
  await mode(rail, system)
  assert.equal(await rail.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), os)
  const duration = p => p.locator('.rail-dial').evaluate(el => parseFloat(getComputedStyle(el).transitionDuration))
  assert.equal(await duration(rail) > 0, !os)
  console.log('Native system mode', system)
  ok(await rail.evaluate(() => window.workbench.openWorkbench()))
  const main = await getPage('index')
  const nav = label => button(main.getByRole('navigation', { name: '科研工作空间' }), label).click()
  const group = main.getByRole('group', { name: '界面动效' })
  const choose = label => button(group, label).click()
  await nav('设置')
  await mode(main, system)
  await group.waitFor()
  assert.equal(await button(group, '跟随系统').getAttribute('aria-pressed'), 'true')
  await choose('完整动效')
  await Promise.all([mode(rail, 'full'), mode(main, 'full')])
  assert.ok(await duration(rail) > 0)
  await main.waitForTimeout(380)
  await sample(main, [['.dock-selection', 'left'], ['.workspace-stage:not([inert])', 'opacity']],
    () => nav('研究计划'), 'main navigation')
  await sample(rail, [['.rail-dial', 'width']], () => expand(rail), 'unfold')
  await spin(rail, false)
  const active = rail.locator('.dial-option[aria-current=true]')
  assert.equal(await active.getAttribute('data-panel'), 'tasks')
  await active.click()
  const panel = await getPage('widget')
  await panel.locator('[data-desktop-page=tasks] .desktop-tab-indicator').waitFor()
  await mode(panel, 'full')
  await panel.waitForTimeout(410)
  await sample(panel, [['.desktop-tab-indicator', 'left']], () => panel.getByRole('tab', {name:'本周'}).click(), 'panel tabs')
  await sample(panel, [['.desktop-panel', 'opacity']], () => open(rail, 'checkin'), 'panel switch')
  const settings = () => button(panel, '面板设置').click()
  await sample(panel, [['.widget-sheet', 'opacity']], settings, 'sheet entrance')
  await panel.keyboard.press('Escape')
  await panel.getByRole('dialog').waitFor({ state:'hidden' })
  await nav('设置')
  await choose('减少动效')
  const allModes = value => Promise.all([rail, main, panel].map(p => mode(p, value)))
  await allModes('reduced')
  await settings()
  assert.equal(await panel.locator('.widget-sheet').evaluate(el => el.getAnimations().length), 0)
  await panel.keyboard.press('Escape')
  await button(panel, '收起面板').click()
  await rail.waitForFunction(() => document.documentElement.dataset.panelOpen === 'false')
  assert.equal(await duration(rail), 0)
  await sample(rail, [['.rail-dial', 'width']], () => expand(rail), 'reduced unfold', true)
  await spin(rail, true)
  await leave(rail)
  await choose('跟随系统')
  await allModes(system)
  await choose('完整动效')
  await allModes('full')
  console.log('PASS live policy across all three windows and restored system choice')
  await app.close()
  app = null
  await launch()
  const reopened = await getPage('rail')
  await reopened.locator('#workbench').waitFor()
  await mode(reopened, 'full')
  assert.equal(ok(await reopened.evaluate(() => window.workbench.motionPreference())), 'full')
  assert.ok(await duration(reopened) > 0)
  await reopened.waitForTimeout(480)
  await sample(reopened, [['.rail-dial', 'width']], () => expand(reopened), 'restart unfold')
  assert.deepEqual(errors, [])
  console.log('PASS device override on restart with no browser media override')
} finally { await app?.close() }
