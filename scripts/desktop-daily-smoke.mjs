import { openShortcut } from './desktop-rail-helpers.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const option = name => process.argv.find(v => v.startsWith('--' + name + '='))?.slice(name.length + 3)
const executablePath = option('executable') || process.env.WORKBENCH_TEST_EXECUTABLE
const out = resolve(option('output') || 'test-results/desktop-daily', String(Date.now()))
mkdirSync(out, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: join(out, 'profile'), WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1', WORKBENCH_DISABLE_GPU_AUTO: '1', WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1', WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1' }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({ executablePath, args: executablePath ? [] : ['.'], env })
app.context().setDefaultTimeout(7500)
const errors = []
app.on('window', window => window.on('pageerror', e => errors.push(e.message)))
const button = (node, name) => node.getByRole('button', { name, exact: true })
const unwrap = result => { assert.equal(result.ok, true, result.error?.message); return result.data }
const day = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
const time = d => d.toTimeString().slice(0, 5)
const shiftedDay = days => { const d = new Date(); d.setDate(d.getDate() + days); return day(d) }
try {
  const rail = await app.firstWindow()
  const open = app.waitForEvent('window')
  await openShortcut(rail, '打卡记录')
  const panel = await open
  const dialog = panel.getByRole('dialog')
  const click = name => button(panel, name).click()
  const field = name => panel.getByLabel(name, { exact: true })
  const snapshot = async () => unwrap(await panel.evaluate(() => window.workbench.widgetSnapshot()))
  const records = async () => unwrap(await panel.evaluate(() => window.workbench.researchReport()))
  const close = async () => { await click('关闭面板'); await dialog.waitFor({ state: 'hidden' }) }
  const shot = async label => {
    await panel.evaluate(() => Promise.allSettled(document.getAnimations().filter(a => Number.isFinite(a.effect?.getTiming().iterations)).map(a => a.finished)))
    await panel.screenshot({ path: join(out, label + '.png'), scale: 'css' })
  }
  await field('填写打卡起止时间').waitFor()
  await click('开启')
  const timer = panel.getByRole('timer')
  await timer.waitFor()
  const due = (await snapshot()).waterReminderAt
  assert.ok(due > Date.now() + 29 * 60000)
  const firstTime = await timer.innerText()
  await panel.waitForFunction(prev => document.querySelector('[role=timer]')?.textContent !== prev, firstTime)
  await click('已喝')
  await panel.waitForFunction(async prior => (await window.workbench.widgetSnapshot()).data.waterReminderAt > prior, due)
  await click('关闭喝水提醒')
  await timer.waitFor({ state: 'hidden' })
  assert.equal((await snapshot()).waterReminderAt, null)
  console.log('PASS water clock updates, restarts and stops')

  await click('心流模式')
  await field('专注事项').fill('梳理实验中的变量与测量误差')
  await field('专注事项').blur()
  const elapsed = field('心流持续时间')
  await panel.waitForFunction(old => document.querySelector('.desktop-focus output')?.textContent !== old, await elapsed.innerText())
  await shot('focus')
  await click('结束心流')
  await click('心流模式')
  assert.equal(await field('专注事项').inputValue(), '梳理实验中的变量与测量误差')
  await click('结束心流')
  assert.equal((await records()).checkins.length, 0)
  console.log('PASS focus duration, subject and independent attendance')

  const end = new Date(Date.now() - 60000)
  const start = new Date(end.getTime() - 30 * 60000)
  await click('填写打卡起止时间')
  await field('打卡日期').fill(day(start))
  await field('开始时间').fill(time(start))
  await field('打卡备注').fill('核对三轮实验结果')
  await dialog.getByRole('checkbox').uncheck()
  await click('开始打卡')
  await dialog.getByText('已开始打卡', { exact: true }).waitFor()
  await close()
  await panel.locator('.widget-active-checkin').click()
  await field('结束时间').fill(time(end))
  await dialog.getByRole('checkbox').setChecked(day(start) !== day(end))
  await click('确认结束')
  await dialog.getByText('打卡已结束', { exact: true }).waitFor()
  assert.equal((await records()).checkins[0].durationMinutes, 30)
  await close()
  await click('填写打卡起止时间')
  await click('补录时段')
  await field('打卡日期').fill(shiftedDay(-3))
  await field('开始时间').fill('22:50')
  await field('结束时间').fill('00:05')
  await dialog.getByRole('checkbox').check()
  await field('打卡备注').fill('跨日数据整理')
  await shot('backfill')
  await click('保存打卡')
  await dialog.getByText('已保存', { exact: true }).waitFor()
  assert.ok((await records()).checkins.some(c => c.endsNextDay && c.durationMinutes === 75))
  await close()
  console.log('PASS actual start, finish and overnight time entry')

  for (const [label, days, notes] of [['出差', -8, '异地采集数据'], ['休假', -9, '调休']]) {
    await click(label)
    await field('开始日期').fill(shiftedDay(days))
    await field('结束日期').fill(shiftedDay(days))
    await field('出差或休假备注').fill(notes)
    await click('保存' + label)
    await dialog.getByText('已保存', { exact: true }).waitFor()
    await close()
  }
  assert.equal((await records()).absences.length, 2)
  await click('选择统计月份')
  const lastMonth = day(new Date(end.getFullYear(), end.getMonth() - 1, 1)).slice(0, 7)
  await field('统计开始月份').fill(lastMonth)
  await click('应用区间')
  await panel.locator('.attendance-period-form').waitFor({ state: 'hidden' })
  assert.equal((await snapshot()).preferences.attendancePeriod.startMonth, lastMonth)
  await click('查看本月打卡')
  await click('本周')
  await click('本月')
  await shot('month')
  await dialog.locator('.widget-attendance-date button').first().click()
  await field('打卡备注').waitFor()
  await panel.keyboard.press('Escape')
  await panel.locator('.widget-attendance-date button:focus').waitFor()
  await panel.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.ok(await button(panel, '查看本月打卡').evaluate(el => el === document.activeElement))
  console.log('PASS leave, travel, intervals, nested back and focus')

  await click('面板设置')
  await dialog.locator('[data-widget-theme="midnight"]').click()
  await panel.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  const automatic = dialog.getByRole('switch', { name: '自动适配屏幕' })
  if (await automatic.isChecked()) await automatic.click()
  const scale = dialog.getByRole('slider', { name: '面板大小' })
  for (const [key, value] of [['Home', .6], ['ArrowRight', .65], ['End', 1]]) {
    await scale.press(key)
    await panel.waitForFunction(expected => Number(document.documentElement.style.getPropertyValue('--widget-scale')) === expected, value)
    await panel.waitForFunction(() => !document.querySelector('.widget-scale input').disabled)
    assert.equal((await snapshot()).preferences.scale, value)
    const fits = await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1)
    assert.ok(fits)
  }
  await shot('dark-settings')
  await dialog.getByRole('button', { name: /天气城市/ }).click()
  await field('搜索城市').fill('杭州')
  await panel.keyboard.press('Escape')
  await dialog.locator('[data-sheet-link="city"]:focus').waitFor()
  await close()
  console.log('PASS native scale changes, theme and local city draft')

  await openShortcut(rail, '任务总览')
  const tabs = panel.getByRole('tab')
  await tabs.first().focus()
  for (const [key, index] of [['End', 3], ['ArrowRight', 0], ['ArrowLeft', 3], ['Home', 0]]) {
    await panel.keyboard.press(key)
    assert.ok(await tabs.nth(index).evaluate(el => el === document.activeElement && el.getAttribute('aria-selected') === 'true'))
  }
  await field('新任务').fill('在未选择项目时先保留内容')
  await click('选择项目后即可创建任务')
  assert.ok(await field('任务所属项目').evaluate(el => el === document.activeElement))
  await openShortcut(rail, '打卡记录')
  await field('填写打卡起止时间').waitFor()
  await openShortcut(rail, '任务总览')
  assert.equal(await field('新任务').inputValue(), '在未选择项目时先保留内容')
  console.log('PASS tab traversal, project prompt and quick entry draft')
  assert.deepEqual(errors, [])
  console.log(out)
} finally {
  await app.close()
}
