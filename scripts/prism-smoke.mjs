import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const output = resolve(process.env.PRISM_SHOTS ?? 'test-results/prism', String(Date.now()))
const env = { ...process.env, WORKBENCH_DATA_DIR: join(output, 'profile') }
for (const feature of [
  'WIDGET_AUTO',
  'ARXIV_AUTO',
  'NOTIFICATIONS',
  'METADATA_AUTO',
  'GPU_AUTO',
  'CODEX_AUTO',
  'ENCOURAGEMENT_AUTO'
])
  env['WORKBENCH_DISABLE_' + feature] = '1'
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(output, { recursive: true })
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(
  exe
    ? { executablePath: resolve(exe), args: ['--workbench'], env }
    : { args: [resolve('.'), '--workbench'], env }
)
app.context().setDefaultTimeout(10000)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const capture = async (name) => {
  await page.waitForTimeout(450)
  await page.screenshot({ path: join(output, name + '.png'), scale: 'css' })
}
const resize = async (width, height) => {
  await app.evaluate(
    ({ BrowserWindow }, bounds) => {
      const main = BrowserWindow.getAllWindows().find((w) =>
        w.webContents.getURL().includes('index.html')
      )
      if (main.isMaximized()) main.unmaximize()
      main.setContentSize(...bounds)
      main.webContents.setBackgroundThrottling(false)
    },
    [width, height]
  )
  await page.waitForFunction((w) => Math.abs(innerWidth - w) < 10, width)
}
const theme = async (value) => {
  await page
    .locator('.appearance-switch button')
    .nth(value === 'dark' ? 2 : 0)
    .click()
  await page.waitForFunction((name) => document.documentElement.dataset.theme === name, value)
}
const orb = page.locator('.light-orb')
const readEye = () =>
  orb.evaluate((node) => {
    const css = getComputedStyle(node)
    return ['--gaze-x', '--gaze-y'].map((key) => Number(css.getPropertyValue(key)))
  })
const motion = async (level) => {
  assert.ok((await page.evaluate((value) => window.workbench.setMotionPreference(value), level)).ok)
  await page.waitForFunction((level) => document.documentElement.dataset.motion === level, level)
}
try {
  await orb.waitFor()
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), env.WORKBENCH_DATA_DIR)
  await page.evaluate(async () => {
    const api = window.workbench
    const read = (r) => {
      if (!r.ok) throw Error(r.error.message)
      return r.data
    }
    const today = new Date().toLocaleDateString('en-CA')
    const agenda = [
      ['多模态表征学习', 'blue', '整理组会实验结果', '讨论消融实验方案'],
      ['论文写作', 'amber', '修改论文方法部分', '核对图表和参考文献'],
      ['数据归档', 'sage', '整理复现实验脚本', '标注训练集划分']
    ]
    for (const [index, [name, colorKey, ...items]] of agenda.entries()) {
      const project = read(await api.createProject({ name, colorKey, description: '' }))
      for (const [i, title] of items.entries()) {
        const start = 9 + index * 3 + i
        const task = read(
          await api.createTask({
            title,
            projectId: project.id,
            scheduledDate: today,
            startTime: String(start).padStart(2, '0') + ':00',
            endTime: start + 1 + ':00'
          })
        )
        if (index === 0) read(await api.completeTask(task.id, true))
      }
    }
  })
  await page.reload()
  await resize(1440, 920)
  await motion('full')
  await page.locator('.today-progress-ring').waitFor()
  for (const variant of ['light', 'dark']) {
    await theme(variant)
    await page.mouse.move(700, 780)
    await page.waitForTimeout(260)
    const canvas = await page.evaluate(
      () => getComputedStyle(document.querySelector('.app-shell')).backgroundColor
    )
    assert.equal(canvas, variant === 'light' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)')
    await capture('today-' + variant)
  }
  await page.mouse.move(105, 750)
  await page.waitForTimeout(230)
  const left = await readEye()
  await page.mouse.move(1350, 100)
  await page.waitForTimeout(260)
  const right = await readEye()
  assert.ok(
    left[0] < -0.56 && left[1] > 0.44 && right[0] > 0.92,
    'gaze must follow the cursor beyond the hitbox'
  )
  await page.locator('.titlebar-search').hover()
  await page.waitForSelector('.control-light[data-lit]')
  assert.equal(await page.locator('.control-light').count(), 1)
  await capture('reflection')
  await page.locator('.task-row .task-checkbox[aria-checked=false]').first().click()
  await page.waitForFunction(
    () => document.querySelector('.today-progress-count strong')?.textContent === '3'
  )
  await page.waitForFunction(() => document.querySelector('.light-orb')?.dataset.mood === 'smile')
  assert.equal(await page.locator('.halo-gauge text').first().textContent(), '50%')
  await page.waitForTimeout(1320)
  await motion('reduced')
  await page.mouse.move(20, 620)
  await page.waitForTimeout(180)
  assert.deepEqual(await readEye(), [0, 0])
  assert.equal(await page.locator('.control-light').count(), 0)
  assert.equal(await orb.evaluate((n) => n.getAnimations({ subtree: true }).length), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS neutral canvases, distant gaze, local highlight, saved task feedback, motion toggle',
    output
  )
} finally {
  await app.close()
}
