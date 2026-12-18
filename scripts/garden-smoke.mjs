// Real workspaces, synthetic records. Nothing is read from the user's profile.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron as electron, chromium } from 'playwright'
import { preview } from 'vite'

const output = resolve('test-results/prism', process.argv[2] || 'garden-' + Date.now())
const env = { ...process.env, WORKBENCH_DATA_DIR: join(output, 'profile') }
for (const key of [
  'WIDGET_AUTO',
  'GPU_AUTO',
  'CODEX_AUTO',
  'ARXIV_AUTO',
  'METADATA_AUTO',
  'ENCOURAGEMENT_AUTO',
  'NOTIFICATIONS'
])
  env['WORKBENCH_DISABLE_' + key] = '1'
delete env.ELECTRON_RUN_AS_NODE
mkdirSync(output, { recursive: true })
const errors = []
let app, site, browser, page, phone
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
async function capture(target, name) {
  await target.waitForTimeout(610)
  const result = await target.evaluate(() => {
    const areas = [
      '.workspace-stage:not([inert])',
      '.workspace-body',
      '.codex-welcome',
      '.day-spectrum',
      '.ticket-content',
      '.mobile-scroll',
      '.xiaoyan-scroll',
      '.bottom-nav',
      '.codex-composer',
      '.agenda-actions',
      '.date-strip',
      '.app-header'
    ]
    return [...document.querySelectorAll(areas.join(','))]
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth - e.clientWidth])
  })
  await target.screenshot({ path: join(output, name + '.png'), scale: 'css' })
  assert.deepEqual(result, [], name + ' horizontal overflow')
  console.log('PASS', name)
}
const resize = async (width, height) => {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const w = BrowserWindow.getAllWindows().find((win) =>
        win.webContents.getURL().includes('index.html')
      )
      if (w.isMaximized()) w.unmaximize()
      w.setContentSize(...size)
      w.webContents.setBackgroundThrottling(false)
      w.showInactive()
    },
    [width, height]
  )
}
try {
  const exe = env.WORKBENCH_TEST_EXECUTABLE
  app = await electron.launch(
    exe
      ? { executablePath: resolve(exe), args: ['--workbench'], env }
      : { args: ['.', '--workbench'], env }
  )
  page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.getByRole('heading', { name: '今日计划', exact: true }).waitFor()
  await resize(1440, 920)
  const records = await page.evaluate(async () => {
    const w = window.workbench
    const read = (result) => {
      if (!result.ok) throw new Error(result.error.message)
      return result.data
    }
    const today = new Date().toLocaleDateString('en-CA')
    const projects = []
    for (const [name, colorKey] of [
      ['遥感影像研究', 'blue'],
      ['博士论文', 'sage'],
      ['论文写作', 'amber'],
      ['文献阅读', 'violet']
    ]) {
      projects.push(read(await w.createProject({ name, colorKey, description: '' })))
    }
    const tasks = []
    for (const [title, idx, start, end, priority, done, description] of [
      ['核对上次实验的训练日志', 0, '08:30', '09:45', 'none', true, '检查各轮次的训练记录。'],
      ['校对组会报告中的图表', 1, '10:10', '11:30', 'none', true, '核对图注和图例。'],
      [
        '补充跨区域泛化实验',
        0,
        '13:30',
        '15:10',
        'high',
        false,
        '保持训练参数不变，用不同区域的影像复现实验，记录边缘区域的重建误差。'
      ],
      ['修改论文方法部分', 2, '16:00', '17:30', 'medium', false, '补充网络结构和损失函数的定义。'],
      [
        '阅读光谱重建方向的新论文',
        3,
        '19:15',
        '20:30',
        'low',
        false,
        '记录研究问题、对照方法和关键结论。'
      ],
      ['整理研究笔记与待验证的问题', 1, null, null, 'none', false, '']
    ]) {
      const task = read(
        await w.createTask({
          title,
          projectId: projects[idx].id,
          scheduledDate: today,
          startTime: start,
          endTime: end,
          priority,
          description
        })
      )
      tasks.push(done ? read(await w.completeTask(task.id, true)) : task)
    }
    const checkin = read(
      await w.saveCheckin({
        date: today,
        startTime: '08:30',
        endTime: '11:35',
        endsNextDay: false,
        notes: '实验分析与组会准备'
      })
    )
    return { tasks, projects, checkin }
  })
  await page.reload()
  await page.locator('.day-spectrum').waitFor()
  const theme = async (name) => {
    await button(page, name === 'light' ? '浅色模式' : '深色模式').click()
    await page.locator('html[data-theme=' + name + ']').waitFor()
  }
  const nav = async (id) => {
    await page.locator('.dock-item[data-section="' + id + '"]').click()
    await page.waitForTimeout(380)
  }
  await theme('light')
  await capture(page, 'today')
  assert.equal(await page.locator('.spectrum-event').count(), 5)
  await page.locator('.spectrum-event').last().hover()
  await page.locator('.spectrum-preview').waitFor()
  assert.match(await page.locator('.task-row[data-highlighted=true]').innerText(), /阅读光谱重建/)
  await capture(page, 'timeline-preview')
  await page.locator('.spectrum-event').last().click()
  await page.locator('.task-inspector').waitFor()
  await capture(page, 'day-detail')
  await page.keyboard.press('Escape')
  await page.locator('.task-inspector').waitFor({ state: 'hidden' })
  await button(page, '专注卡').click()
  const center = page.locator('.ticket-plane[data-current=true]')
  const title = () => center.locator('h3').innerText()
  const first = await title()
  await capture(page, 'ticket')
  const edge = page.locator('.ticket-edge').last()
  const side = await edge.boundingBox()
  await page.mouse.click(side.x + side.width - 52, side.y + side.height / 2)
  await page.waitForTimeout(550)
  assert.notEqual(await title(), first)
  await button(page, '上一张专注卡').click()
  await page.waitForTimeout(550)
  assert.equal(await title(), first)
  await button(page, '下一张专注卡').click()
  await page.waitForTimeout(540)
  assert.notEqual(await title(), first)
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(510)
  assert.equal(await title(), first)
  await button(center, '完成任务').click()
  await button(center, '恢复任务').waitFor()
  assert.equal(await page.locator('.today-progress-count strong').innerText(), '3')
  await button(center, '恢复任务').click()
  await button(center, '完成任务').waitFor()
  assert.equal(await page.locator('.today-progress-count strong').innerText(), '2')
  await theme('dark')
  await capture(page, 'ticket-night')
  await button(page, '任务列表').click()
  await capture(page, 'today-night')
  await page.locator('.workspace-header .pal-button').click({ clickCount: 3, delay: 60 })
  await page.locator('.research-sky').waitFor()
  await capture(page, 'sky-night')
  await theme('light')
  await capture(page, 'sky')
  await button(page, '设计实验').click()
  assert.match(await page.locator('#codex-message').inputValue(), /对照实验/)
  await button(page, '安排计划').click()
  await button(page, '准备组会汇报材料').click()
  assert.equal(await page.locator('#plan-message').inputValue(), '准备组会汇报材料')
  await capture(page, 'plan')
  await nav('reports')
  await page.locator('.goal-orbits').waitFor()
  assert.equal(await page.locator('.goal-history').count(), 3)
  assert.ok((await page.locator('.goal-history .history-dot[opacity="1"]').count()) > 0)
  await capture(page, 'reports')
  await page.locator('.report-goal[data-metric=papers]').hover()
  await capture(page, 'reports-active')
  await theme('dark')
  await capture(page, 'reports-night')
  await nav('planner')
  await resize(1100, 700)
  await page.evaluate(async () => {
    await window.workbench.updateInterfacePreferences({ fontSize: 18 })
    await window.workbench.setMotionPreference('reduced')
  })
  await page.reload()
  await page.locator('.day-spectrum').waitFor()
  await capture(page, 'day-small')
  await button(page, '专注卡').click()
  await capture(page, 'ticket-small')
  assert.ok(
    await page
      .locator('.ticket-skip button')
      .last()
      .evaluate(
        (node) =>
          node.getBoundingClientRect().bottom <=
          node.closest('.workspace-body').getBoundingClientRect().bottom
      )
  )
  await nav('codex')
  await capture(page, 'sky-small')
  assert.equal(
    await page
      .locator('.sky-dust')
      .first()
      .evaluate((el) => el.getAnimations().length),
    0
  )
  await app.close()
  app = undefined
  site = await preview({
    configFile: 'vite.mobile.config.ts',
    build: { outDir: resolve(env.MOBILE_DIST || 'out-mobile') },
    preview: { host: '127.0.0.1', port: 5198, strictPort: false }
  })
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1
  })
  await context.addInitScript(({ projects, tasks, checkin }) => {
    const id = '00000000-0000-4000-8000-000000000067'
    const records = {}
    const baseline = {}
    for (const [kind, entries] of Object.entries({
      project: projects,
      task: tasks,
      checkin: [checkin]
    }))
      for (const t of entries) {
        records[kind + ':' + t.id] = t
        baseline[kind + ':' + t.id] = {
          kind,
          record_id: t.id,
          payload: t,
          revision: 1,
          updated_at: t.updatedAt
        }
      }
    localStorage.setItem(
      'CapacitorStorage.research-mobile-account',
      JSON.stringify({ id, email: 'garden@example.test' })
    )
    localStorage.setItem(
      'CapacitorStorage.research-mobile-data-' + id,
      JSON.stringify({ records, baseline, lastSyncedAt: new Date().toISOString() })
    )
  }, records)
  await context.route('https://**/*', (route) => route.abort())
  phone = await context.newPage()
  phone.setDefaultTimeout(9000)
  phone.on('pageerror', (e) => errors.push(e.message))
  await phone.goto(site.resolvedUrls.local[0])
  await button(phone, '查看专注卡').waitFor()
  await capture(phone, 'phone')
  await button(phone, '查看专注卡').tap()
  const mobileTitle = () => phone.locator('.ticket-plane[data-current=true] h3').innerText()
  const initial = await mobileTitle()
  await capture(phone, 'phone-ticket')
  assert.ok(await phone.locator('.ticket-plane[data-current=true] .ticket-complete').isVisible())
  assert.ok(
    await phone
      .locator('.ticket-skip')
      .evaluate(
        (node) =>
          node.getBoundingClientRect().bottom <=
          document.querySelector('.bottom-nav').getBoundingClientRect().top + 1
      )
  )
  const cd = await context.newCDPSession(phone)
  const bounds = await phone.locator('.ticket-stage').boundingBox()
  const y = Math.round(bounds.y + 85)
  for (const [type, x] of [
    ['touchStart', 260],
    ['touchMove', 220],
    ['touchMove', 161],
    ['touchMove', 72],
    ['touchEnd', null]
  ]) {
    await cd.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] })
    await phone.waitForTimeout(55)
  }
  await cd.detach()
  await phone.waitForTimeout(510)
  assert.notEqual(await mobileTitle(), initial)
  assert.equal(await phone.locator('.mobile-shell').getAttribute('data-page'), 'tasks')
  await button(phone, '切回任务列表').tap()
  const phoneNav = (name) => button(phone.locator('.bottom-nav'), name).tap()
  await phoneNav('打卡')
  await capture(phone, 'phone-time')
  await phone.emulateMedia({ colorScheme: 'dark' })
  await capture(phone, 'phone-time-night')
  await phoneNav('日程')
  await capture(phone, 'phone-night')
  await button(phone, '查看专注卡').tap()
  await capture(phone, 'phone-ticket-night')
  await button(phone, '切回任务列表').tap()
  const orb = phone.locator('.app-header .compact-companion')
  for (let i = 0; i < 3; i++) await orb.tap()
  await phone.locator('.research-sky').waitFor()
  await capture(phone, 'phone-sky-night')
  await phone.emulateMedia({ colorScheme: 'light' })
  await capture(phone, 'phone-sky')
  await button(phone, '设计实验').tap()
  assert.match(await phone.getByLabel('发给小研的消息').inputValue(), /对照实验/)
  await phone.keyboard.press('Escape')
  await phone.setViewportSize({ width: 320, height: 660 })
  await phone.emulateMedia({ reducedMotion: 'reduce' })
  await phone.addStyleTag({
    content: ':root{font-size:18px;--safe-area-inset-top:24px;--safe-area-inset-bottom:18px}'
  })
  await capture(phone, 'phone-small')
  await button(phone, '查看专注卡').tap()
  await capture(phone, 'phone-ticket-small')
  assert.ok(
    await phone
      .locator('.ticket-plane[data-current=true] .ticket-complete')
      .evaluate(
        (node) =>
          node.getBoundingClientRect().bottom <=
          document.querySelector('.bottom-nav').getBoundingClientRect().top + 1
      )
  )
  assert.deepEqual(errors, [])
} catch (error) {
  const target = phone || page
  if (target && !target.isClosed())
    await target.screenshot({ path: join(output, 'failure.png') }).catch(() => {})
  console.log(errors)
  throw error
} finally {
  await app?.close()
  await browser?.close()
  await site?.close()
}
