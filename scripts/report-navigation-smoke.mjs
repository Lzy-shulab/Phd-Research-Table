import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

// Exercise local date pickers and real report data through the app APIs.
const dir = resolve('test-results/report-navigation', String(Date.now()))
mkdirSync(dir, {recursive:true})
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const env = {
  ...process.env, WORKBENCH_DATA_DIR:join(dir, 'profile'), WORKBENCH_DISABLE_WIDGET_AUTO:'1',
  WORKBENCH_DISABLE_ARXIV_AUTO:'1', WORKBENCH_DISABLE_NOTIFICATIONS:'1', WORKBENCH_DISABLE_METADATA_AUTO:'1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1', WORKBENCH_DISABLE_GPU_AUTO:'1', WORKBENCH_DISABLE_CODEX_AUTO:'1'
}
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch(exe ? {executablePath:exe, args:[], env} : {args:['.'], env})
app.context().setDefaultTimeout(10000)
const errors = []
const page = await app.firstWindow()
page.on('pageerror', e=>errors.push(e.message))
const button = name => page.getByRole('button',{name,exact:true})
const wait = (test, arg) => page.waitForFunction(test, arg, {timeout:9000})
const visible = page.locator('.workspace-stage:not([inert])')
const snap = name => page.screenshot({path:join(dir,name+'.png'), scale:'css',animations:'disabled'})
const nav = name => page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name,exact:true}).click()
const dialogGone = () => page.locator('[role=dialog]').first().waitFor({state:'detached'})
const get = result => { assert.equal(result.ok, true, result.error?.message); return result.data }
const field = name => page.getByLabel(name, { exact: true })
const resize = (width, height) => app.evaluate(({ BrowserWindow }, [w,h]) => BrowserWindow.getAllWindows()[0].setContentSize(w,h), [width,height])
const key = name => page.keyboard.press(name)
const focusInside = async selector => wait(selector => document.activeElement?.matches(selector), selector)
const assertFit = async () => {
  const issues = await visible.locator('.report-panel,.report-goal,.report-local-period,.report-activity-layout,.report-heatmap,.report-chart,.report-day-detail').evaluateAll(nodes =>
    nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => [n.className, n.clientWidth, n.scrollWidth]))
  assert.deepEqual(issues, [])
}
const aligned = async () => {
  await wait(() => {
    const groups = [...document.querySelectorAll('.reports-workspace .moving-segment')].filter(group => group.offsetWidth)
    if (groups.length !== 6) return false
    return groups.every(group => {
      const selected = group.querySelector('[aria-pressed=true]').getBoundingClientRect()
      const marker = group.querySelector('.segment-marker').getBoundingClientRect()
      return Math.abs(selected.left - marker.left) <= 1 && Math.abs(selected.width - marker.width) <= 1 && Math.abs(selected.top - marker.top) <= 1
    })
  })
}
try {
  await resize(1480, 950)
  await page.getByRole('heading', {name:'今日计划',exact:true}).waitFor()
  const date = field('新任务安排日期')
  await date.fill('2026-09-30')
  await date.focus()
  await key('Alt+ArrowDown')
  await focusInside('.date-picker .mini-day[aria-pressed=true]')
  await key('ArrowRight')
  await focusInside('.date-picker .mini-day[aria-label="2026年10月1日"]')
  await key('ArrowDown')
  await key('PageUp')
  await focusInside('.date-picker .mini-day[aria-label="2026年9月8日"]')
  await key('Enter')
  await dialogGone()
  assert.equal(await date.inputValue(), '2026-09-08')
  assert.ok(await date.evaluate(node => node === document.activeElement))
  assert.equal(await page.locator('.mini-calendar .mini-day[tabindex="0"]').count(), 1)
  console.log('PASS keyboard calendar selection, month boundary and focus return')

  get(await page.evaluate(input => window.workbench.saveCheckin(input), {
    date:'2026-08-31',startTime:'23:00',endTime:'00:50',endsNextDay:true,notes:'跨日数据整理'
  }))
  get(await page.evaluate(input => window.workbench.saveCheckin(input), {
    date:'2026-09-01',startTime:'08:30',endTime:'11:30',endsNextDay:false,notes:'填写实验记录'
  }))
  await nav('研究报表')
  await button('目标与项目').click()
  await field('每月完成任务目标').fill('8')
  await field('每月读完论文目标').fill('12')
  await button('保存目标与项目').click()
  await page.locator('.report-settings').waitFor({state:'detached'})
  const labels = ['完成任务','读完论文','打卡时长','科研活动','研究打卡']
  for (const label of labels) await field(label+'月份').fill('2026-09')
  await aligned()
  const clock = page.getByRole('group', {name:'打卡时长周期'})
  await clock.getByRole('button', {name:'按月'}).focus()
  await key('ArrowLeft')
  await field('打卡时长周次').click()
  await page.getByRole('option').nth(1).click()
  assert.match(await field('打卡时长周次').innerText(), /第二周/)
  for (const label of labels.filter(name => name !== '打卡时长')) {
    assert.equal(await field(label+'周次').count(), 0)
    assert.equal(await field(label+'月份').inputValue(), '2026-09')
  }
  await clock.getByRole('button', {name:'按周'}).focus()
  for(const step of ['ArrowRight','ArrowLeft','ArrowRight']) await key(step)
  await aligned()
  await assertFit()
  await snap('reports')
  console.log('PASS goal persistence, independent selectors and interrupted sliding markers')

  const checkin = visible.locator('#report-checkins')
  const heat = checkin.locator('.report-heatmap')
  await heat.scrollIntoViewIfNeeded()
  await heat.locator('[tabindex="0"]').focus()
  await key('End')
  await key('ArrowUp')
  await focusInside('#report-checkins .report-hover-anchor:has([data-date="2026-09-23"])')
  await key('Home')
  await key('Enter')
  await checkin.locator('[data-date="2026-09-01"].is-selected').waitFor()
  assert.equal(await heat.locator('[tabindex="0"]').count(), 1)
  assert.equal(await checkin.locator('.report-checkin-row').count(), 2)
  assert.match(await checkin.locator('.report-day-summary').textContent(), /3 小时 50 分钟/)
  await heat.locator('[data-date="2026-09-01"]').hover()
  await page.getByRole('tooltip').filter({hasText:'跨日数据整理'}).waitFor()
  await key('Escape')
  await page.getByRole('tooltip').waitFor({state:'hidden'})
  await checkin.getByRole('button',{name:'编辑打卡 2026-09-01',exact:true}).click()
  await field('打卡备注').fill('修订观测记录')
  await button('保存打卡修改').click()
  await checkin.getByText('修订观测记录',{exact:true}).waitFor()
  await button('登记出差').click()
  await field('出差或休假开始日期').fill('2026-09-07')
  await field('出差或休假结束日期').fill('2026-09-08')
  await button('保存出差日期').click()
  await checkin.locator('[data-date="2026-09-07"]').getByText('差',{exact:true}).waitFor()
  await checkin.scrollIntoViewIfNeeded()
  await snap('daily-record')
  console.log('PASS chart keyboard navigation, cross-date records, notes and travel')

  await button('登记津贴').click()
  await field('津贴到账日期').fill('2026-09-18')
  await field('津贴金额').fill('1580.25')
  await field('津贴来源').fill('助研津贴')
  await button('保存津贴').click()
  await page.locator('.report-finance-total strong').filter({hasText:/1,?580.25/}).waitFor()
  const bars = page.locator('.report-chart-bars')
  await bars.scrollIntoViewIfNeeded()
  await bars.locator('[tabindex="0"]').focus()
  await key('End')
  for (let i=0;i<3;i++) await key('ArrowLeft')
  await page.getByRole('tooltip').filter({hasText:'助研津贴'}).waitFor()
  assert.equal(await bars.locator('[tabindex="0"]').count(),1)
  await snap('receipts')
  const values = get(await page.evaluate(() => window.workbench.researchReport()))
  assert.equal(values.stipends[0].amountCents, 158025)
  assert.equal(values.settings.goals.month.tasks, 8)
  assert.equal(values.absences.length,1)
  console.log('PASS stipend chart, keyboard tooltip and exact stored amount')

  await nav('设置')
  await button('极夜黑背景').click()
  await wait(() => document.documentElement.dataset.theme==='dark')
  await button('特大字号 18').click()
  await wait(() => document.documentElement.dataset.textSize==='18')
  await resize(1100,720)
  await nav('研究报表')
  await clock.getByRole('button',{name:'按周'}).click()
  await aligned()
  await assertFit()
  const rows = await visible.locator('.report-goal .report-local-period').evaluateAll(groups => groups.map(el => el.getBoundingClientRect().right))
  assert.ok(Math.max(...rows) - Math.min(...rows) < 2, 'Three independent selectors share the same right edge')
  assert.equal(await page.locator('.orbit-diagram [data-orbit]').count(), 3)
  await visible.locator('.report-goals').scrollIntoViewIfNeeded()
  await snap('large-type-dark')
  await page.emulateMedia({reducedMotion:'reduce'})
  await clock.getByRole('button',{name:'按月'}).click()
  assert.equal(await clock.locator('.segment-marker').evaluate(node => node.getAnimations().length),0)
  await aligned()
  assert.deepEqual(errors,[])
  console.log('PASS narrow, 18px, dark and reduced motion')
  console.log(dir)
} catch(error) {
  await snap('review')
  throw error
} finally { await app.close() }
