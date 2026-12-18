import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const output = resolve(process.env.BOARD_SHOTS ?? 'test-results/pinboard', String(Date.now()))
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
    : { args: [resolve(process.env.BOARD_BUILD ?? '.'), '--workbench'], env }
)
app.context().setDefaultTimeout(10000)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const nav = (label) =>
  page.locator('.planner-nav button').filter({ hasText: label }).first().click()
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
const geometry = async () => {
  const notes = await page.locator('.plan-note').evaluateAll((items) =>
    items.map((element) => {
      const card = element.getBoundingClientRect()
      const pin = element.querySelector('.paper-pin').getBoundingClientRect()
      const header = element.querySelector('.plan-note-header').getBoundingClientRect()
      const scroll = element.querySelector('.plan-note-task-scroll')
      return {
        centered: Math.abs(card.left + card.width / 2 - pin.left - pin.width / 2) < 1,
        clear: pin.bottom <= header.top + 2,
        headerFits: header.right <= card.right,
        width: element.scrollWidth <= element.clientWidth + 2,
        rows: Array.from(scroll.querySelectorAll('.task-row')).filter(
          (row) => row.getBoundingClientRect().bottom <= scroll.getBoundingClientRect().bottom + 1
        ).length
      }
    })
  )
  assert.equal(notes.length, 6)
  for (const note of notes)
    assert.ok(
      note.centered &&
        note.clear &&
        note.headerFits &&
        note.width &&
        note.rows > 0 &&
        note.rows <= 3,
      JSON.stringify(note)
    )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
}
try {
  await page.locator('.planner-nav button').first().waitFor()
  const records = await page.evaluate(async () => {
    const api = window.workbench
    const unwrap = (result) => {
      if (!result.ok) throw Error(result.error.message)
      return result.data
    }
    unwrap(await api.setAppearance('light'))
    unwrap(await api.updateInterfacePreferences({ fontSize: 14, plannerDisplay: 'notes' }))
    const names = [
      [
        '蓝色',
        'blue',
        '多模态表征学习',
        '整理跨模态对比实验结果',
        '复查数据增强参数',
        '补充消融实验',
        '标注数据集划分'
      ],
      [
        '琥珀',
        'amber',
        '论文写作与返修',
        '回复第二位审稿人的意见',
        '核对附录实验数据',
        '整理图表清单',
        '修改讨论部分'
      ],
      [
        '青绿',
        'sage',
        '野外观测实验',
        '确认观测点和样本编号',
        '联系实验室管理员',
        '核对传感器标定结果'
      ],
      ['紫色', 'violet', '本学期读书会', '准备下次组会分享', '整理阅读笔记', '更新讨论提纲'],
      ['蔷薇', 'rose', '学术交流', '确认会议日程', '准备口头报告', '更新演示文稿'],
      ['石板', 'slate', '数据与代码归档', '备份原始光谱数据', '整理实验脚本', '更新复现说明']
    ]
    const ids = []
    for (const [index, [, colorKey, name, ...titles]] of names.entries()) {
      const project = unwrap(await api.createProject({ name, colorKey, description: '' }))
      for (const [i, title] of titles.entries()) {
        const date = new Date()
        date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + ((index + i) % 7))
        const scheduledDate = date.toLocaleDateString('en-CA')
        const hour = 9 + index
        const task = unwrap(
          await api.createTask({
            title,
            projectId: project.id,
            scheduledDate,
            ...(i !== 2 && {
              startTime: String(hour).padStart(2, '0') + ':00',
              endTime: String(hour + 1) + ':00'
            })
          })
        )
        if (i === titles.length - 1) unwrap(await api.completeTask(task.id, true))
        ids.push(task.id)
      }
    }
    return ids
  })
  await page.reload()
  await resize(1600, 1000)
  await nav('全部任务')
  const notes = page.getByRole('button', { name: '项目卡片', exact: true })
  if ((await notes.getAttribute('aria-pressed')) !== 'true') await notes.click()
  await page.locator('.paper-pin').first().waitFor()
  const showBoard = () =>
    page.locator('.plan-note-board').evaluate((n) => n.scrollIntoView({ block: 'end' }))
  await showBoard()
  await capture('board-light')
  await geometry()
  await theme('dark')
  await showBoard()
  await capture('board-dark')
  const blue = page.locator('.plan-note.project-blue')
  await blue.locator('.task-checkbox[aria-checked=false]').first().click()
  await blue.getByText('已完成 2 / 4').waitFor()
  assert.match(await blue.locator('.project-meter span').getAttribute('style'), /0\.5/)
  await blue.locator('.plan-note-task-scroll').focus()
  await page.keyboard.press('End')
  await page.waitForFunction(
    () => document.querySelector('.project-blue .plan-note-task-scroll').scrollTop > 0
  )
  await page.getByLabel('筛选任务', { exact: true }).fill('消融实验')
  await page.waitForFunction(() => document.querySelectorAll('.plan-note').length === 1)
  assert.equal(await blue.locator('.plan-note-count').innerText(), '已完成 2 / 4')
  await page.getByLabel('筛选任务', { exact: true }).fill('')
  await page.mouse.move(2, 2)
  await nav('日历')
  await page.locator('.calendar-day-heading').first().waitFor()
  if ((await page.locator('.calendar-day-heading').count()) === 1)
    await page.locator('.calendar-day-heading').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.calendar-day-heading').length === 7)
  assert.equal(await page.locator('.calendar-day-heading.is-focused-date').count(), 1)
  await capture('calendar-dark')
  await theme('light')
  await capture('calendar-light')
  await page.locator('.calendar-day-heading').nth(2).click()
  await page.waitForFunction(() => document.querySelectorAll('.calendar-day-heading').length === 1)
  await page.getByRole('button', { name: '返回周视图' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.calendar-day-heading').length === 7)
  assert.equal(
    await page
      .locator('.calendar-day-heading')
      .nth(2)
      .evaluate((el) => el.classList.contains('is-focused-date')),
    true
  )
  await nav('全部任务')
  await resize(1140, 780)
  await page.evaluate(async () => {
    await window.workbench.setMotionPreference('reduced')
    const result = await window.workbench.updateInterfacePreferences({
      fontSize: 18,
      compactMode: true
    })
    if (!result.ok) throw Error(result.error.message)
  })
  await page.reload()
  await nav('全部任务')
  await page.locator('.paper-pin').first().waitFor()
  await capture('board-compact')
  await geometry()
  assert.equal(
    await page
      .locator('.paper-pin')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    'none'
  )
  assert.equal(
    (await page.evaluate(() => window.workbench.desktopTasks())).data.tasks.length,
    records.length
  )
  assert.deepEqual(errors, [])
  console.log(
    'Pinboard passed: light, dark, compact, progress, keyboard scrolling, filtering and calendar controls.',
    output
  )
} catch (error) {
  await capture('failure')
  console.error(errors)
  throw error
} finally {
  await app.close()
}
