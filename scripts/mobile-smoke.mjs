import { preview } from 'vite'
import { inspectContentFit } from './inspect-content-fit.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const directory = resolve(process.env.MOBILE_SHOTS ?? 'test-results/mobile/screenshots')
const site = process.env.MOBILE_DIST
  ? await preview({
      configFile: 'vite.mobile.config.ts',
      build: { outDir: resolve(process.env.MOBILE_DIST) },
      preview: { host: '127.0.0.1', port: 5187, strictPort: false }
    })
  : null
mkdirSync(directory, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true
})
// Exercise the same compatibility limit as older Android WebViews.
await context.addInitScript(() => {
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: undefined })
})
const page = await context.newPage()
await page.addInitScript(() => {
  window.Capacitor = {
    PluginHeaders: [{ name: 'TaylorPortal', methods: [{ name: 'read', rtype: 'promise' }] }],
    nativePromise: (plugin, method, options) => {
      if (plugin !== 'TaylorPortal' || method !== 'read') throw Error('Unexpected native method')
      return window.readPortal(options.manuscriptId)
    }
  }
})
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const today = new Date(),
  day = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const yesterday = new Date(today)
yesterday.setDate(today.getDate() - 1)
const userId = randomUUID(),
  projectId = randomUUID(),
  taskId = randomUUID(),
  now = new Date().toISOString()
const user = {
  id: userId,
  email: 'mobile-test@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: now
}
const payload = Buffer.from(
  JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })
).toString('base64url')
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${payload}.local-test`,
  refresh_token: 'test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user
}
const remote = new Map()
const add = (kind, id, data) =>
  remote.set(`${kind}:${id}`, { kind, record_id: id, payload: data, revision: 1, updated_at: now })
const progressDay = (delta) =>
  day(new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta))
const paperId = 'submission.' + randomUUID()
const paperTitle = 'Learning Robust Visual Representations from Sparse Multimodal Observations'
const paper = {
  id: paperId,
  title: paperTitle,
  journal: 'npj heritage science',
  manuscriptId: randomUUID(),
  stages: [
    ['Submission received', -33],
    ['Technical check', -31],
    ['Editorial assignment', -31],
    ['With editor', -31],
    ['Peer review', -2]
  ].map(([name, d]) => ({ id: randomUUID(), name, occurredOn: progressDay(d) })),
  revisionCompleted: false,
  revisionDueDate: null,
  ended: false,
  createdAt: now
}
add('checkin', paperId, paper)
const secondId = 'submission.' + randomUUID()
add('checkin', secondId, {
  ...paper,
  id: secondId,
  title:
    'An Interpretable Framework for Cross-Domain Image Retrieval with Limited Supervision and Hierarchical Semantic Constraints',
  journal: 'GIScience & Remote Sensing',
  manuscriptId: randomUUID(),
  stages: [{ id: randomUUID(), name: 'With Journal Administrator', occurredOn: progressDay(-4) }]
})
const thirdId = 'submission.' + randomUUID()
add('checkin', thirdId, {
  ...paper,
  id: thirdId,
  title: '多尺度视觉特征的对齐与跨模态检索方法研究',
  journal: '计算机学报',
  manuscriptId: 'CS-26-0809',
  revisionDueDate: progressDay(7),
  stages: [{ id: randomUUID(), name: 'Major revision', occurredOn: progressDay(-10) }]
})
add('project', projectId, {
  id: projectId,
  name: '多模态学习',
  description: '',
  colorKey: 'sage',
  archivedAt: null,
  createdAt: now,
  updatedAt: now
})
add('task', taskId, {
  id: taskId,
  title: '整理组会实验结果',
  description: '汇总不同设置下的指标变化',
  status: 'planned',
  projectId,
  priority: 'medium',
  scheduledDate: day(today),
  dueDate: null,
  startTime: '09:00',
  endTime: '10:30',
  reminderMinutes: null,
  estimatedMinutes: null,
  deferredUntil: null,
  seriesId: null,
  recurrence: null,
  occurrenceDate: null,
  checklist: [],
  milestone: '',
  linkedPaperId: null,
  linkedSubmissionId: null,
  sourceType: 'manual',
  sourceId: null,
  order: 0,
  createdAt: now,
  updatedAt: now,
  completedAt: null
})
const revisionTaskId = randomUUID()
const linkedId = thirdId.slice('submission.'.length)
add('task', revisionTaskId, {
  ...remote.get('task:' + taskId).payload,
  id: revisionTaskId, title: '增加低标注率对照实验', description: '返修稿',
  status: 'inbox', scheduledDate: null, startTime: null, endTime: null,
  linkedSubmissionId: linkedId, sourceId: linkedId, sourceType: 'submission'
})
const secondProject = randomUUID()
add('project', secondProject, {
  id: secondProject,
  name: '论文写作',
  description: '',
  colorKey: 'amber',
  archivedAt: null,
  createdAt: now,
  updatedAt: now
})
const tomorrow = new Date(today)
tomorrow.setDate(today.getDate() + 1)
const past = new Date(today)
past.setDate(8)
past.setMonth(past.getMonth() - 2)
const pastId = randomUUID(),
  oldId = randomUUID()
if (today.getHours() >= 10) {
  const morningId = randomUUID()
  add('checkin', morningId, {
    id: morningId,
    date: day(today),
    startTime: '07:45',
    endTime: '09:55',
    durationMinutes: 130,
    notes: '整理组会实验结果',
    createdAt: now
  })
}
add('checkin', pastId, {
  id: pastId,
  date: day(past),
  startTime: '14:00',
  endTime: '15:00',
  durationMinutes: 60,
  notes: '文献阅读',
  createdAt: now
})
add('checkin', oldId, {
  id: oldId,
  date: day(past),
  durationMinutes: 65,
  notes: '旧记录',
  createdAt: now
})
for (const [title, startTime, endTime, scheduledDate, project, completed] of [
  ['讨论消融实验方案', '11:00', '11:45', today, projectId, false],
  ['修改论文方法部分', '14:30', '16:30', today, secondProject, false],
  ['核对图表和参考文献', '17:00', '18:00', today, secondProject, true],
  ['实验室周会', '10:00', '11:30', tomorrow, projectId, false],
  ['提交阅读笔记', '11:00', '12:00', yesterday, secondProject, true]
]) {
  const id = randomUUID()
  add('task', id, {
    ...remote.get('task:' + taskId).payload,
    id,
    projectId: project,
    scheduledDate: day(scheduledDate),
    startTime,
    endTime,
    title,
    status: completed ? 'completed' : 'planned',
    completedAt: completed ? now : null
  })
}
add('gpu', 'latest', {
  auth: 'ready',
  error: null,
  updatedAt: now,
  total: 2,
  idle: 1,
  busy: 1,
  unknown: 0,
  servers: [
    {
      id: 'test-server',
      name: '视觉计算实验室',
      collectedAt: now,
      fresh: true,
      warning: '',
      devices: [
        {
          id: 'a',
          key: 'a',
          index: 0,
          name: 'NVIDIA RTX 4090',
          state: 'busy',
          utilization: 82,
          memoryUsedMb: 18320,
          memoryTotalMb: 24564,
          owners: ['测试用户'],
          workloads: 2
        },
        {
          id: 'b',
          key: 'b',
          index: 1,
          name: 'NVIDIA RTX 4090',
          state: 'idle',
          utilization: 0,
          memoryUsedMb: 50,
          memoryTotalMb: 24564,
          owners: [],
          workloads: 0
        }
      ]
    }
  ]
})
add('codex', 'latest', {
  windows: [
    { label: '5 小时', durationMinutes: 300, remainingPercent: 72, resetsAt: Date.now() + 3600000 },
    {
      label: '本周',
      durationMinutes: 10080,
      remainingPercent: 48,
      resetsAt: Date.now() + 172800000
    }
  ],
  availableResetCredits: 2,
  resetExpirations: [Date.now() + 86400000, null],
  updatedAt: Date.now(),
  error: null
})
// A few months of historical sessions exercise the same single-page read used on a real account.
for (const month of [8, 9, 10, 11]) {
  for (let d = 1; d <= 28; d++) {
    const date = day(new Date(2026, month - 1, d))
    if (date >= day(yesterday) || date === day(past) || d % 7 === 0 || d % 7 === 6) continue
    const id = randomUUID(),
      hours = 4 + (d % 5)
    add('checkin', id, {
      id,
      date,
      startTime: '09:00',
      endTime: 9 + hours + ':00',
      durationMinutes: hours * 60,
      notes: '',
      createdAt: now
    })
  }
}
let network = 0,
  reads = 0,
  online = true
for (const [i, month] of [0, 1, 3, 4, 5, 6, 8, 9, 10, 11].entries()) {
  const id = 'stipend.' + randomUUID()
  add('checkin', id, {
    id,
    amountCents: [100000, 150000, 280000, 105000, 200000, 100000, 120000, 270000, 230000, 156000][
      i
    ],
    receivedOn: day(new Date(today.getFullYear(), month, 10)),
    source: '助研津贴',
    notes: '',
    createdAt: now
  })
}
await context.route('https://ddaetdqyownwtsoyazsf.supabase.co/**', async (route) => {
  network++
  if (!online) return route.abort('internetdisconnected')
  const request = route.request(),
    url = new URL(request.url())
  const fulfill = (value) => route.fulfill({ json: value })
  if (url.pathname.includes('/auth/v1/token')) return fulfill(session)
  if (url.pathname.includes('/auth/v1/user')) return fulfill(user)
  if (url.pathname.includes('/auth/v1/logout')) return fulfill({})
  if (url.pathname.endsWith('/rpc/research_sync_write')) {
    const body = request.postDataJSON(),
      key = `${body.p_kind}:${body.p_id}`,
      old = remote.get(key)
    if ((old?.revision ?? 0) !== body.p_base_revision)
      return fulfill({ applied: false, record: old })
    const record = {
      kind: body.p_kind,
      record_id: body.p_id,
      payload: body.p_payload,
      revision: body.p_base_revision + 1,
      updated_at: new Date().toISOString()
    }
    remote.set(key, record)
    return fulfill({ applied: true, record })
  }
  if (url.pathname.endsWith('/research_sync_records')) {
    reads++
    const recordId = url.searchParams.get('record_id')
    if (recordId?.startsWith('eq.')) return fulfill([remote.get('checkin:' + recordId.slice(3))].filter(Boolean))
    return fulfill(
      [...remote.values()].sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.record_id.localeCompare(b.record_id)
      )
    )
  }
  throw new Error(`Unexpected request ${url.pathname}`)
})
const wait = async (predicate) => {
  const limit = Date.now() + 10000
  while (!predicate()) {
    if (Date.now() > limit) throw new Error('Cloud assertion timed out')
    await page.waitForTimeout(100)
  }
}
async function checkJournal() {
  const journal = page.locator('.journal-pull:visible')
  await journal.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  assert.ok(await journal.evaluate(el=>{
    const message = el.querySelector('p').getBoundingClientRect()
    return [...el.querySelectorAll('button')].every(button=>{
      const box=button.getBoundingClientRect()
      return box.bottom<=message.top || box.right<=message.left
    })
  }), 'Journal controls overlap the message')
}
async function screenshot(name) {
  const checkFit = process.env.CHECK_FIT === 'submissions'
    ? /^(submissions|revision-tasks|timeline|progress-editor|phone-journal)/.test(name)
    : !!process.env.CHECK_FIT
  if (checkFit && name !== 'failure' && !name.includes('dark')) {
    const journal = name.startsWith('timeline') || name.startsWith('phone-journal')
    if (journal) await checkJournal()
    const size = page.viewportSize()
    await page.setViewportSize({width:320,height:680})
    const style = await page.addStyleTag({content:':root {font-size:20px;--safe-area-inset-top:30px;--safe-area-inset-bottom:22px} *, *::before, *::after {animation:none!important;transition:none!important}'})
    if (journal) await checkJournal()
    const issues = await page.evaluate(inspectContentFit)
    const separation = await page.evaluate(() => {
      const dialog=document.querySelector('.editor-page')
      const content=document.querySelector('.mobile-scroll')
      const nav=document.querySelector('.bottom-nav')
      if (dialog) {
        const header=dialog.querySelector('.editor-header').getBoundingClientRect()
        const box=dialog.querySelector('.editor-content').getBoundingClientRect()
        return header.top>=30 && box.top>=header.bottom && box.bottom<=innerHeight-22
      }
      if (!content) return true
      const box=content.getBoundingClientRect(), bar=nav.getBoundingClientRect()
      return box.top>=30 && box.bottom<=bar.top && bar.bottom<=innerHeight-22 &&
        content.scrollWidth<=content.clientWidth+1 && nav.scrollWidth<=nav.clientWidth+2
    })
    assert.ok(separation, 'Content area overlaps navigation or system bars on '+name)
    await page.screenshot({path:resolve(directory,'fit-'+name+'.png'), animations:'disabled'})
    assert.deepEqual(issues, [], 'Layout on '+name+' '+issues.join(', '))
    if (name==='timeline') {
      const last=page.getByRole('list',{name:'投稿时间线'}).locator('button').last()
      assert.ok(await last.evaluate(el=>{
        el.scrollIntoView({block:'center',behavior:'instant'})
        const rect=el.getBoundingClientRect()
        const bounds=el.closest('.mobile-scroll').getBoundingClientRect()
        return rect.top>=bounds.top && rect.bottom<=bounds.bottom &&
          el.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))
      }), 'Last stage cannot be reached above the navigation bar')
    }
    await style.evaluate(el=>el.remove())
    await page.setViewportSize(size)
    if (journal) await checkJournal()
  }
  await page.screenshot({
    path: resolve(directory, name + '.png'),
    fullPage: false,
    animations: 'disabled'
  })
}
async function layout() {
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    'Horizontal overflow'
  )
}
try {
  await page.goto(site?.resolvedUrls.local[0] ?? 'http://127.0.0.1:5181')
  await page.getByRole('heading', { name: '科研便签', exact: true }).waitFor()
  const companion = page.getByRole('button', { name: '和小研玩一下' })
  await companion.tap()
  await companion.locator('.light-orb[data-mood="smile"]').waitFor()
  await screenshot('login-393')
  await page.getByLabel('同步账号邮箱').fill(user.email)
  await page.getByLabel('密码', { exact: true }).fill('isolated-test-password')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const update = async () => {
    const before = reads
    await click('更新')
    await wait(() => reads > before)
    await page.locator('.update-button:not(:disabled)').waitFor()
    assert.equal(reads, before + 1)
  }
  await click('登录')
  await page.getByRole('heading', { name: '研究日程' }).waitFor()
  assert.equal(reads, 0)
  const started = Date.now()
  await update()
  console.log(
    'Initial manual refresh:',
    remote.size,
    'records,',
    reads,
    'list request(s),',
    Date.now() - started,
    'ms on local fixture'
  )
  await page
    .getByRole('button', { name: /整理组会实验结果/ })
    .last()
    .waitFor()
  await screenshot('tasks-393')
  await layout()
  await click('查看专注卡')
  const ticket = page.locator('.ticket-plane[data-current=true]')
  const shownTitle = await ticket.locator('h3').innerText()
  const shown = [...remote.values()].find(row => row.payload?.title === shownTitle).payload
  assert.deepEqual(await ticket.locator('.matrix-label').allTextContents(), [
    shown.startTime, shown.endTime
  ])
  assert.equal(await ticket.locator('.matrix-time svg').count(), 2)
  await screenshot('schedule-range')
  await click('切回任务列表')
  const beforeDraft = network
  for (let i = 0; i < 3; i++) await companion.tap()
  const chat = page.getByRole('dialog', { name: '小研 AI', exact: true })
  await chat.getByRole('button', { name: '带入今日日程' }).tap()
  const draft = await chat.getByLabel('发给小研的消息').inputValue()
  assert.match(draft, /整理组会实验结果/)
  assert.doesNotMatch(draft, /实验室周会/)
  assert.equal(network, beforeDraft)
  await chat.getByRole('button', { name: '返回' }).tap()
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('tasks-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await click('展开月历')
  await page.locator('.date-cell[aria-label^="' + day(tomorrow) + '"]').click()
  await page.getByText('实验室周会', { exact: true }).waitFor()
  await screenshot('agenda-month')
  await click('收起月历')
  await click('今天')
  // A scheduled item keeps its ID while the phone reschedules it and the desktop responds.
  await page.getByText('整理组会实验结果', { exact: true }).click()
  await page.getByLabel('计划日期', { exact: true }).fill(day(tomorrow))
  await page.getByLabel('开始时间', { exact: true }).fill('13:30')
  await page.getByLabel('结束时间', { exact: true }).fill('14:45')
  await page.getByLabel('电脑提前提醒（分钟）').fill('20')
  await click('保存任务')
  assert.equal(remote.get('task:' + taskId).payload.startTime, '09:00')
  await update()
  await wait(() => remote.get('task:' + taskId).payload.startTime === '13:30')
  const schedule = remote.get('task:' + taskId)
  assert.equal(schedule.payload.scheduledDate, day(tomorrow))
  assert.equal(schedule.payload.endTime, '14:45')
  assert.equal(schedule.payload.reminderMinutes, 20)
  assert.equal(
    await page
      .locator('.date-cell[aria-pressed=true]')
      .getAttribute('aria-label')
      .then((v) => v.startsWith(day(tomorrow))),
    true
  )
  Object.assign(schedule.payload, {
    scheduledDate: day(today),
    startTime: '09:15',
    endTime: '10:30'
  })
  schedule.revision++
  await update()
  await click('今天')
  await page.getByText('09:15', { exact: true }).waitFor()
  await click('全部待办')
  await page.getByLabel('筛选项目').selectOption(secondProject)
  assert.equal(await page.getByText('整理组会实验结果', { exact: true }).count(), 0)
  await page.getByLabel('筛选项目').selectOption('')
  await page.locator('.segments').getByRole('button', { name: '按日期' }).click()
  await page.getByRole('button', { name: '新增任务', exact: true }).click()
  await page.getByLabel('任务名称').fill('手机新增任务')
  await page.getByLabel('所属项目').selectOption(projectId)
  await page.locator('.editor-header').getByRole('button', { name: '和小研玩一下' }).tap()
  assert.notEqual(await page.locator('.editor-page').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)')
  await screenshot('task-editor-393')
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Tab')
    assert.equal(
      await page.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]'))),
      true
    )
  }
  assert.equal(await page.evaluate(() => document.getElementById('root').inert), true)
  await page.getByRole('button', { name: '保存任务', exact: true }).click()
  assert.equal(await page.evaluate(() => document.getElementById('root').inert), false)
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '新增任务')
  await update()
  await wait(() => [...remote.values()].some((row) => row.payload?.title === '手机新增任务'))
  await page.getByRole('button', { name: '完成任务：手机新增任务', exact: true }).click()
  await update()
  await wait(() =>
    [...remote.values()].some(
      (row) => row.payload?.title === '手机新增任务' && row.payload.status === 'completed'
    )
  )
  await page.getByRole('button', { name: '打卡', exact: true }).click()
  await page.locator('[data-panel=checkin]').waitFor()
  await page.locator('.mobile-scroll').evaluate(el => el.scrollTop = 0)
  await screenshot('attendance-light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('attendance-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await click('出差')
  await page.getByLabel('开始日期').fill('2026-10-31')
  await page.getByLabel('结束日期').fill('2026-11-02')
  await screenshot('trip-editor')
  await click('保存出差')
  await page.getByText(/10 月出差及请假合计 1 天/).waitFor()
  await click('下一月')
  await page.getByText(/11 月出差及请假合计 2 天/).waitFor()
  await click('请假')
  await page.getByLabel('开始日期').fill('2026-11-02')
  await click('保存请假')
  await page
    .getByRole('alert')
    .filter({ hasText: /已有出差/ })
    .waitFor()
  await page.getByLabel('开始日期').fill('2026-11-08')
  await click('保存请假')
  await page.getByText(/11 月出差及请假合计 3 天/).waitFor()
  const actual = [...remote.values()]
    .filter(
      (row) =>
        row.kind === 'checkin' &&
        row.payload?.date?.startsWith('2026-11') &&
        !['01', '02', '08'].includes(row.payload.date.slice(-2))
    )
    .reduce((total, row) => total + row.payload.durationMinutes / 60, 0)
  assert.equal(
    Number(
      await page
        .locator('.attendance-periods button')
        .last()
        .locator('strong')
        .evaluate((el) => el.firstChild.textContent)
    ),
    actual
  )
  await page
    .locator('.attendance-periods')
    .getByText(/目标 216 小时/)
    .waitFor()
  assert.equal([...remote.values()].filter((row) => row.kind === 'absence').length, 0)
  await update()
  assert.equal([...remote.values()].filter((row) => row.kind === 'absence').length, 2)
  await click('展开月历')
  await page.locator('.mobile-scroll').evaluate(el => el.scrollTop = 0)
  await screenshot('attendance-month')
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('attendance-month-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await click('编辑请假 2026-11-08')
  await page.getByLabel('结束日期').fill('2026-11-09')
  await click('保存请假')
  await page.getByText(/11 月出差及请假合计 4 天/).waitFor()
  await click('编辑请假 2026-11-08')
  await click('移除登记')
  await click('确认删除')
  await page.getByText(/11 月出差及请假合计 2 天/).waitFor()
  await update()
  await click('收起月历')
  await click('今天')
  await click('历史记录')
  await page.getByLabel('打卡日历跳转日期').fill(day(past))
  await click('编辑 ' + day(past) + ' 14:00 打卡')
  await page.getByLabel('结束时间').fill('16:15')
  await click('保存打卡')
  await update()
  await wait(() => remote.get('checkin:' + pastId).payload.durationMinutes === 135)
  await click('编辑 ' + day(past) + ' 时长 打卡')
  await page.getByLabel('分钟', { exact: true }).fill('35')
  await click('保存打卡')
  await update()
  await wait(() => remote.get('checkin:' + oldId).payload.durationMinutes === 95)
  assert.equal(remote.get('checkin:' + oldId).payload.startTime, undefined)
  await page.getByText('旧记录', { exact: true }).scrollIntoViewIfNeeded()
  await screenshot('history-393')
  await click('编辑 ' + day(past) + ' 14:00 打卡')
  await click('删除打卡')
  await click('确认删除')
  await update()
  await wait(() => remote.get('checkin:' + pastId).payload === null)
  await click('今天')
  const swipe = async (left, y = 130) => {
    const session = await context.newCDPSession(page)
    const touch = async (type, x) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] })
    const start = left ? 300 : 55,
      end = left ? 55 : 300
    await touch('touchStart', start)
    for (let i = 1; i <= 6; i++) await touch('touchMove', start + ((end - start) * i) / 6)
    await touch('touchEnd', null)
    await session.detach()
    await page.waitForTimeout(270)
  }
  await swipe(true)
  await page.getByRole('heading', { name: '津贴', exact: true }).waitFor()
  await swipe(false)
  await page.getByRole('heading', { name: '研究打卡', exact: true }).waitFor()
  await swipe(true)
  const record = async (date, cash, duration) => {
    await page.locator('.tutoring-pane .earnings').getByRole('button', { name: '记一笔' }).click()
    if (!duration) await click('－ 扣款')
    await page.getByLabel('记账日期').fill(date)
    await page.getByLabel('金额（元）', { exact: true }).fill(cash)
    if (duration) await click(duration + ' 小时')
    assert.equal(await page.getByRole('dialog').locator('textarea').count(), 0)
    await click('保存记录')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  const before = new Set(remote.keys())
  const beforeIncome = network
  const lessonAt = (d) => day(new Date(today.getFullYear(), today.getMonth(), d))
  const ledger = page.locator('.tutoring-pane')
  const amount = () => ledger.locator('.income-figure').textContent()
  await record(lessonAt(5), '150.35', '1.5')
  await record(lessonAt(5), '200.65', '2')
  assert.equal(await amount(), '¥351.00')
  assert.equal(await ledger.locator('.lesson-list li').count(), 2)
  await ledger.getByRole('button', { name: /编辑 .*200\.65 元/ }).click()
  await page.getByLabel('金额（元）', { exact: true }).fill('199.65')
  await page.getByLabel('分钟', { exact: true }).fill('25')
  await screenshot('lesson-editor')
  await click('保存记录')
  assert.equal(await amount(), '¥350.00')
  for (const [d, fee, duration] of [
    [2, '150', '1.5'],
    [6, '400', '2'],
    [7, '200', '2'],
    [9, '150', '1.5'],
    [12, '200', '2'],
    [13, '400', '2'],
    [14, '250', '2.5'],
    [11, '70', null]
  ]) {
    await record(lessonAt(d), fee, duration)
  }
  await page.locator('.mobile-scroll').evaluate(el => el.scrollTop = 0)
  assert.equal(await amount(), '¥2,030.00')
  assert.equal(await ledger.locator('[data-tone=expense] small').innerText(), '-70')
  assert.equal(await ledger.locator('[data-tone=credit] small').first().innerText(), '+150')
  await screenshot('tutoring-393')
  await layout()
  const annual = ledger.locator('.year-link')
  assert.equal(await annual.locator('strong').textContent(), '¥2,030.00')
  await annual.click()
  const report = page.getByRole('dialog', { name: '年度津贴' })
  const net = report.locator('.income-figure')
  assert.equal(await net.textContent(), '¥19,140.00')
  assert.equal(await report.locator('tbody tr').count(), 12)
  assert.deepEqual(await report.locator('tfoot td').allTextContents(), [
    '2,030.00', '17,110.00', '19,140.00'
  ])
  await screenshot('allowance-year')
  await click('上一年')
  assert.equal(await net.textContent(), '¥0.00')
  await click('下一年')
  assert.equal(await net.textContent(), '¥19,140.00')
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('allowance-year-320-dark')
  assert.ok(await report.locator('.allowance-months').evaluate(el => el.scrollWidth <= el.clientWidth))
  await click('返回')
  await page.setViewportSize({ width: 393, height: 852 })
  await screenshot('tutoring-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 320, height: 680 })
  await layout()
  await screenshot('tutoring-320')
  assert.equal(
    await ledger
      .locator('.date-cell small')
      .evaluateAll((nodes) => nodes.every((n) => n.clientWidth <= n.parentElement.clientWidth)),
    true
  )
  await page.setViewportSize({ width: 393, height: 852 })
  await click('上一月')
  assert.equal(await amount(), '¥0.00')
  await click('下一月')
  await ledger.locator('.date-cell[aria-label^="' + lessonAt(5) + '"]').click()
  await ledger.getByRole('button', { name: /编辑 .*199\.65 元/ }).click()
  await click('删除记录')
  await click('确认删除')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(await amount(), '¥1,830.35')
  assert.equal(await annual.locator('strong').textContent(), '¥1,830.35')
  await page.reload()
  await click('津贴')
  await ledger.locator('.income-figure').waitFor()
  assert.equal(await amount(), '¥1,830.35')
  assert.equal(network, beforeIncome)
  assert.deepEqual(new Set(remote.keys()), before)
  await click('科研津贴')
  await page.getByText('助研津贴', { exact: true }).waitFor()
  await screenshot('research-393')
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('research-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await click('记津贴')
  await page.getByLabel('到账金额（元）').fill('568.35')
  await page.getByLabel('来源（选填）').fill('科研助理')
  await click('保存津贴')
  await page.getByText('科研助理', { exact: true }).waitFor()
  assert.equal(network, beforeIncome)
  await update()
  const newGrant = [...remote.values()].find((row) => row.payload?.source === '科研助理')
  assert.equal(newGrant.payload.amountCents, 56835)
  assert.ok(newGrant.record_id.startsWith('stipend.'))
  await page.getByText('科研助理', { exact: true }).click()
  await click('删除津贴')
  await click('确认删除')
  await update()
  assert.equal(remote.get(newGrant.kind + ':' + newGrant.record_id).payload, null)
  await click('打卡')
  await page.getByRole('button', { name: '补录', exact: true }).click()
  await page.getByLabel('日期', { exact: true }).fill(day(yesterday))
  await page.getByLabel('开始时间').fill('09:00')
  await page.getByLabel('结束时间').fill('12:00')
  await page.getByRole('button', { name: '保存打卡', exact: true }).click()
  await update()
  await wait(() =>
    [...remote.values()].some(
      (row) => row.kind === 'checkin' && row.payload?.durationMinutes === 180
    )
  )
  await click('今天')
  await page.getByRole('button', { name: '开始打卡', exact: true }).click()
  await page.getByRole('button', { name: '结束打卡', exact: true }).waitFor()
  await update()
  await wait(() =>
    [...remote.values()].some((row) => row.kind === 'checkin' && row.payload?.durationMinutes === 0)
  )
  await screenshot('checkin-393')
  await layout()
  await page.locator('.active-checkin').click()
  assert.equal(await page.getByLabel('保持打卡进行中').isChecked(), true)
  await page.getByLabel('备注').fill('进行中修改')
  await click('保存打卡')
  await update()
  await wait(() =>
    [...remote.values()].some(
      (row) => row.payload?.notes === '进行中修改' && row.payload.durationMinutes === 0
    )
  )
  const beforePaper = network
  await click('投稿')
  await page.getByText(paperTitle, { exact: true }).waitFor()
  await screenshot('submissions')
  await layout()
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('submissions-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await click('待返修 1')
  assert.equal(await page.locator('.manuscript').count(), 1)
  await page.getByLabel('搜索投稿').fill('CS-26-0809')
  await page.locator('.manuscript-heading').click()
  const taskCheck = page.getByRole('checkbox', {name: '增加低标注率对照实验'})
  await taskCheck.click()
  await page.locator('.paper-tasks [aria-checked="true"]').waitFor()
  await screenshot('revision-tasks')
  await click('清除投稿搜索')
  await click('进行中 3')
  await page.getByLabel('投稿排序').selectOption('waiting')
  await page.getByLabel('投稿排序').selectOption('group')
  assert.equal(remote.get('task:' + revisionTaskId).payload.status, 'inbox')
  await click('展开投稿 ' + paperTitle)
  await page.waitForTimeout(330)
  const rail = page.getByRole('list', { name: '投稿时间线' })
  assert.deepEqual(await rail.locator('.stage-name').allTextContents(),paper.stages.map(s=>s.name))
  assert.equal(await rail.locator('[aria-current="step"] .stage-name').innerText(),paper.stages.at(-1).name)
  await click('从投稿开始')
  assert.deepEqual(
    await rail.locator('.stage-name').allTextContents(),
    paper.stages.map((s) => s.name).reverse()
  )
  await click('最新在前')
  await page.mouse.move(4,3)
  await page.waitForTimeout(240)
  const yPositions = await rail
    .locator('button')
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().y))
  assert.ok(yPositions.every((y, i) => !i || y > yPositions[i - 1] + 40))
  await screenshot('timeline')
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('timeline-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 320, height: 688 })
  await screenshot('timeline-320')
  await layout()
  await page.setViewportSize({ width: 393, height: 852 })
  await click('更新进度')
  await click('Minor revision')
  await page.getByLabel('返修截止日（选填）').fill(progressDay(10))
  await screenshot('progress-editor')
  await click('保存进度')
  await rail.getByText('Minor revision', { exact: true }).waitFor()
  assert.equal(network, beforePaper)
  await click('编辑进度 Minor revision ' + day(today))
  await page.getByLabel('进度名称').fill('Revision requested')
  await click('保存进度')
  await rail.getByText('Revision requested', { exact: true }).waitFor()
  await click('编辑投稿信息')
  await page.getByLabel('已结束', { exact: true }).check()
  await click('保存投稿')
  await page.locator('.manuscript[data-ended=true]').waitFor()
  await click('编辑投稿信息')
  await page.getByLabel('已结束', { exact: true }).uncheck()
  await click('保存投稿')
  await rail.getByText('Revision requested', { exact: true }).waitFor()
  assert.equal(network, beforePaper)
  await update()
  assert.equal(remote.get('checkin:' + paperId).payload.stages.at(-1).name, 'Revision requested')
  assert.equal(remote.get('task:' + revisionTaskId).payload.status, 'completed')
  assert.equal(remote.get('checkin:' + paperId).payload.revisionDueDate, progressDay(10))
  await click('编辑进度 Revision requested ' + day(today))
  await click('删除进度')
  await click('确认删除')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await click('新投稿')
  await screenshot('new-submission')
  await page.getByLabel('论文标题', { exact: true }).fill('移动端创建的论文')
  await page.getByLabel('期刊或会议', { exact: true }).fill('示例会议')
  await click('保存投稿')
  await page.getByText('移动端创建的论文', { exact: true }).waitFor()
  await update()
  assert.equal(remote.get('checkin:' + paperId).payload.stages.length, 5)
  assert.ok(
    [...remote.values()].some(
      (row) => row.record_id.startsWith('submission.') && row.payload.title === '移动端创建的论文'
    )
  )
  // Exercise the packaged dashboard reader without a desktop or real publisher account.
  const target = remote.get('checkin:' + secondId).payload
  const portal = await context.newPage()
  const script = readFileSync('src/portal/taylor-cards.js', 'utf8')
  const card = (id) => `<article class="submission-list-item">
    <div class="submission-id"><span>${id}</span></div>
    <div class="detail title"><span class="info">${target.title.replaceAll(' ', '')}</span></div>
    <div class="detail journal"><span class="info">GIScience &amp; Remote Sensing</span></div>
    <div class="detail status"><span class="info">Under Review</span></div>
    <div class="submission-stage">
      <div class="step-progress-item"><time datetime="${progressDay(-4)}"></time><span class="status">Manuscript Submitted</span></div>
      <div class="step-progress-item"><span class="date">${progressDay(-4)}</span><span class="status">With Journal Administrator</span></div>
      <div class="step-progress-item completed-status"><span class="date">${progressDay(-1)}</span><span class="status">Under Review</span></div>
      <div class="step-progress-item current-status"><span class="date">${progressDay(-1)}</span><span class="status">Under Review</span></div>
      <div class="step-progress-item future-status"><span class="date">${progressDay(1)}</span><span class="status">Decision</span></div>
    </div>
  </article>`
  await portal.route('**/*', (route) => route.fulfill({
    contentType: 'text/html', body: card('other') + card(target.manuscriptId)
  }))
  await portal.goto('https://rp.tandfonline.com/dashboard/')
  let cancelled = true
  let unavailable = false
  let headlineOnly = false
  await page.exposeFunction('readPortal', async (id) => {
    assert.equal(id, target.manuscriptId)
    if (cancelled) return {}
    if (unavailable) return {cards:[]}
    if (headlineOnly) {
      const last = {status:'Decision pending',date:progressDay(0)}
      return {cards:[{...target,current:[last],history:[last],status:last.status}]}
    }
    const cards = await portal.evaluate(script + '(' + JSON.stringify(id) + ')')
    assert.equal(cards.length, 1)
    return { cards }
  })
  await click('展开投稿 ' + target.title)
  await page.getByRole('button', { name: '通过电脑' }).waitFor()
  await click('同步期刊')
  await page.getByText('已关闭官网，未修改进度。').waitFor()
  assert.equal(await rail.locator('.stage-name').count(), 1)
  cancelled = false
  await click('同步期刊')
  await page.getByText(/手机已补入 2 条进度。含首次投稿/).waitFor()
  await click('同步期刊')
  await page.getByText(/手机进度已对齐。含首次投稿/).waitFor()
  const returned = remote.get('checkin:' + secondId).payload
  assert.deepEqual(returned.stages.map(s => s.name),
    ['Manuscript Submitted', 'With Journal Administrator', 'Under Review'])
  assert.equal(returned.stages[1].id, target.stages[0].id)
  assert.ok(![...remote.keys()].some(k => k.startsWith('checkin:journal.')))
  await page.setViewportSize({ width: 320, height: 720 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('.journal-pull:visible').scrollIntoViewIfNeeded()
  await layout()
  await screenshot('phone-journal-320')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 393, height: 852 })
  unavailable = true
  await click('同步期刊')
  const requestKey = 'checkin:journal.' + secondId.slice('submission.'.length)
  await wait(()=>remote.get(requestKey)?.payload.state==='requested')
  assert.equal(remote.get(requestKey).payload.mode,'auto')
  await click('停止等待')
  await wait(()=>remote.get(requestKey)?.payload.state==='cancelled')
  assert.deepEqual(remote.get('checkin:'+secondId).payload.stages,returned.stages)
  unavailable = false
  headlineOnly = true
  await click('同步期刊')
  await wait(()=>remote.get(requestKey)?.payload.state==='requested')
  assert.equal(remote.get('checkin:'+secondId).payload.stages.at(-1).name,'Decision pending')
  await click('停止等待')
  await wait(()=>remote.get(requestKey)?.payload.state==='cancelled')
  await portal.close()
  console.log('Phone journal passed: cancellation, exact match, dated history, repeat and cloud upload without a desktop.')
  await click('资源')
  const beforeMonitors = network
  await page.getByRole('button', { name: 'GPU', exact: true }).click()
  await page.getByText('视觉计算实验室', { exact: true }).waitFor()
  await screenshot('gpu-393')
  await layout()
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('gpu-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await swipe(true, 325)
  await page.getByText('剩余额度', { exact: true }).first().waitFor()
  assert.equal(
    await page.getByRole('button', { name: 'Codex', exact: true }).getAttribute('aria-pressed'),
    'true'
  )
  await screenshot('codex-393')
  await page.emulateMedia({ colorScheme: 'dark' })
  await screenshot('codex-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await swipe(false, 280)
  await page.getByText('视觉计算实验室', { exact: true }).waitFor()
  await swipe(false, 260)
  await page.getByRole('heading', { name: '论文投稿', exact: true }).waitFor()
  await swipe(true, 180)
  await click('Codex')
  assert.equal(network, beforeMonitors)
  console.log(
    'Submission timeline, custom milestones, reopening, creation, manual transfer and nested resource swipes passed.'
  )
  await layout()
  await page.setViewportSize({ width: 360, height: 740 })
  await screenshot('codex-360')
  await layout()
  await page.getByRole('navigation').getByRole('button', { name: '日程', exact: true }).click()
  const offlineStart = network
  online = false
  await page.getByRole('button', { name: '新增任务', exact: true }).click()
  await page.getByLabel('任务名称').fill('离线保留任务')
  await page.getByLabel('所属项目').selectOption(projectId)
  await page.getByRole('button', { name: '保存任务', exact: true }).click()
  await page
    .getByRole('button', { name: /离线保留任务/ })
    .last()
    .waitFor()
  await page.reload()
  await page
    .getByRole('button', { name: /离线保留任务/ })
    .last()
    .waitFor()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(300)
  assert.equal(network, offlineStart, 'automatic mobile sync')
  await screenshot('offline-360')
  await layout()
  online = true
  await update()
  await wait(() => [...remote.values()].some((row) => row.payload?.title === '离线保留任务'))
  await page
    .getByRole('button', { name: /离线保留任务/ })
    .first()
    .click()
  await page.getByRole('button', { name: '删除任务', exact: true }).click()
  await page.getByRole('button', { name: '确认删除', exact: true }).click()
  await update()
  await wait(() => ![...remote.values()].some((row) => row.payload?.title === '离线保留任务'))
  await page.getByRole('button', { name: '同步与账号', exact: true }).click()
  await screenshot('account-360')
  await layout()
  await page.getByRole('button', { name: '返回', exact: true }).click()
  online = false
  await page
    .getByRole('button', { name: /整理组会实验结果/ })
    .first()
    .click()
  await page.getByLabel('任务名称').fill('手机保留的标题')
  await page.getByRole('button', { name: '保存任务', exact: true }).click()
  const changed = remote.get(`task:${taskId}`)
  changed.payload.title = '电脑更新的标题'
  changed.revision++
  online = true
  await update()
  await page.getByRole('button', { name: /条记录需要处理同步冲突/ }).waitFor()
  await page.getByRole('button', { name: '同步与账号', exact: true }).click()
  await page.getByRole('heading', { name: '本机', exact: true }).waitFor()
  await page.getByText('电脑更新的标题', { exact: true }).waitFor()
  await screenshot('conflict-360')
  await layout()
  await page.getByRole('button', { name: '使用云端', exact: true }).click()
  await page.getByRole('button', { name: '返回', exact: true }).click()
  await page
    .getByRole('button', { name: /电脑更新的标题/ })
    .last()
    .waitFor()
  await page.setViewportSize({ width: 600, height: 960 })
  await screenshot('tasks-600')
  await layout()
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const label of ['打卡', '津贴', '投稿', '资源', '日程']) {
    await page.locator('.bottom-nav').getByRole('button', { name: label }).tap()
    await companion.tap()
    await companion.locator('.light-orb[data-still="true"]:not([data-mood="curious"])').waitFor()
    const fits = await companion.evaluate((button) => {
      const header = button.closest('header')
      const orb = button.getBoundingClientRect()
      const title = header.querySelector('h1')
      return orb.width >= 44 && title.getBoundingClientRect().right <= orb.left &&
        title.clientHeight < 40 && orb.right <= header.querySelector('.header-actions').getBoundingClientRect().left &&
        header.scrollWidth <= innerWidth
    })
    assert.ok(fits, label)
  }
  await screenshot('companion-320')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await companion.locator('.light-orb[data-still="false"]').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Single read per update, month switches, leave and trips, signed fees, report stipends, offline edits and touch paging passed.'
  )
  console.log(
    'Mobile UI: schedule round trip, task completion and deletion, check-in history, local tutoring CRUD, offline reload/reconnect, account and layouts passed.'
  )
} catch (error) {
  await screenshot('failure')
  throw error
} finally {
  await browser.close()
  await site?.close()
}
