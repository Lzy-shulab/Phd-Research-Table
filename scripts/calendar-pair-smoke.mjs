import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { _electron as electron, chromium } from 'playwright'
import { preview } from 'vite'
import {article,pastedText,reply,findReader} from './journal-fixture.mjs'

// Drive both clients through the project's actual SQL. Only sign-in and the HTTP adapter are simulated.
const root = resolve(process.env.PAIR_OUTPUT ?? 'test-results/paired-calendar', String(Date.now()))
const env = { ...process.env, WORKBENCH_DATA_DIR: join(root, 'desktop-profile') }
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
mkdirSync(root, { recursive: true })
const account = randomUUID()
const credentials = { email: 'calendar@example.test', password: 'isolated-test-session' }
const user = {
  id: account,
  email: credentials.email,
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString()
}
const expiry = Math.floor(Date.now() / 1000) + 3600
const body = Buffer.from(
  JSON.stringify({ sub: account, exp: expiry, role: 'authenticated' })
).toString('base64url')
const session = {
  access_token: 'eyJhbGciOiJIUzI1NiJ9.' + body + '.local-test',
  refresh_token: 'test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: expiry,
  user
}
const db = await PGlite.create()
const bridge = async (url, payload) => {
  if (url.pathname.endsWith('/chat/completions')) {
    assert.ok(JSON.parse(payload).messages.at(-1).content.includes(article.manuscriptId))
    return reply([article])
  }
  if (url.pathname.endsWith('/auth/v1/token')) return session
  if (url.pathname.endsWith('/auth/v1/user')) return user
  if (url.pathname.endsWith('/auth/v1/logout')) return {}
  if (url.pathname.endsWith('/rpc/research_sync_write')) {
    const { p_kind, p_id, p_base_revision, p_payload } = JSON.parse(payload)
    const result = await db.query(
      'select public.research_sync_write($1,$2,$3,$4::jsonb) as result',
      [p_kind, p_id, p_base_revision, p_payload === null ? null : JSON.stringify(p_payload)]
    )
    return result.rows[0].result
  }
  if (url.pathname.endsWith('/research_sync_records')) {
    const recordId = url.searchParams.get('record_id')
    if (recordId?.startsWith('eq.')) {
      return (
        await db.query(
          'select kind,record_id,payload,revision::integer,updated_at from research_sync_records where kind=$1 and record_id=$2',
          ['checkin', recordId.slice(3)]
        )
      ).rows
    }
    const { rows } = await db.query(
      'select kind, record_id, payload, revision::integer, updated_at from research_sync_records order by kind,record_id limit 500'
    )
    return rows
  }
  throw Error('Unexpected test route ' + url.pathname)
}
const server = createServer(async (request, response) => {
  try {
    let payload = ''
    for await (const buffer of request) payload += buffer
    const result = await bridge(new URL(request.url, 'http://127.0.0.1'), payload)
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify(result))
  } catch (failure) {
    response.writeHead(500)
    response.end(JSON.stringify({ message: failure.message }))
  }
})
let desktop, browser, site
try {
  await db.exec(`create schema auth; create role anon; create role authenticated; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema public,auth to authenticated;
    insert into auth.users values ('${account}');`)
  await db.exec(readFileSync('supabase/init.sql', 'utf8'))
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${account}';`)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const exe = process.env.WORKBENCH_TEST_EXECUTABLE
  desktop = await electron.launch(
    exe
      ? { executablePath: resolve(exe), args: ['--workbench'], env }
      : { args: [resolve(process.env.BOARD_BUILD || '.'), '--workbench'], env }
  )
  const window = await desktop.firstWindow()
  window.setDefaultTimeout(11000)
  await window.locator('.planner-nav button').first().waitFor()
  await desktop.evaluate(
    ({ app }, { port, profile }) => {
      if (app.getPath('userData') !== profile) throw Error('Test profile not active')
      const original = globalThis.fetch.bind(globalThis)
      globalThis.fetch = async (input, init) => {
        const request = new Request(input, init)
        const url = new URL(request.url)
        if(url.origin==='http://127.0.0.1:'+port && url.pathname==='/v1/chat/completions')return original(input,init)
        if (!url.hostname.endsWith('.supabase.co'))
          throw Error('Unrelated network disabled in the pairing test')
        const body = request.method === 'GET' ? undefined : await request.text()
        return original('http://127.0.0.1:' + port + url.pathname + url.search, {
          method: request.method,
          body,
          signal: request.signal
        })
      }
    },
    { port: server.address().port, profile: env.WORKBENCH_DATA_DIR }
  )
  const invoke = async (method, ...args) => {
    const result = await window.evaluate(
      async ([method, parameters]) => globalThis.window.workbench[method](...parameters),
      [method, args]
    )
    assert.equal(result.ok, true, result.error?.message)
    if (method.startsWith('cloudSync')) assert.equal(result.data.error, null, result.data.error)
    return result.data
  }
  const date = (offset) => {
    const value = new Date()
    value.setDate(value.getDate() + offset)
    return value.toLocaleDateString('en-CA')
  }
  // Existing months and manuscripts must be pushed on the first desktop sync,
  // even when the user has not opened or edited any of those rows.
  const olderGrants = []
  for (let i = 0; i < 8; i++)
    olderGrants.push(
      await invoke('saveStipend', {
        receivedOn: date(-70 - 31 * i),
        source: '往期项目补贴',
        notes: '',
        amountCents: 85000 + i
      })
    )
  const tracking = await invoke('createSubmission', {
    title: '跨模态实验与数据分析',
    journal: '示例期刊',
    manuscriptId: 'EX-0204',
    stages: [
      { name: 'Submission received', occurredOn: date(-36) },
      { name: 'With editor', occurredOn: date(-36) }
    ],
    reminderEnabled: false,
    reminderDays: 6,
    notes: '仅电脑可见',
    revisionDueDate: null
  })
  const login = await invoke('cloudSyncLogin', credentials)
  assert.deepEqual(login.research, { stipends: 8, submissions: 1 })
  const project = await invoke('createProject', {
    name: '跨端课题',
    colorKey: 'blue',
    description: ''
  })
  const task = await invoke('createTask', {
    title: '整理本周实验',
    scheduledDate: date(0),
    projectId: project.id,
    startTime: '08:45',
    endTime: '10:00'
  })
  const prior = await invoke('saveCheckin', {
    date: date(-45),
    startTime: '20:00',
    endTime: '21:30',
    endsNextDay: false,
    notes: '历史时段'
  })
  const award = await invoke('saveStipend', {
    receivedOn: date(-21),
    source: '助研津贴',
    notes: '项目资助',
    amountCents: 108050
  })
  const trip = await invoke('saveCheckinAbsence', {
    startDate: date(-50),
    endDate: date(-49),
    kind: 'trip',
    notes: ''
  })
  const readCloud = async (kind, id) =>
    (
      await db.query('select payload from research_sync_records where kind=$1 and record_id=$2', [
        kind,
        id
      ])
    ).rows[0]?.payload
  const until = async (predicate) => {
    const deadline = Date.now() + 8000
    while (!(await predicate())) {
      if (Date.now() > deadline) throw Error('No automatic synchronization after edit')
      await new Promise((done) => setTimeout(done, 120))
    }
  }
  await until(
    async () =>
      (await readCloud('task', task.id))?.startTime === '08:45' &&
      (await readCloud('checkin', prior.id))?.durationMinutes === 90 &&
      (await readCloud('checkin', 'stipend.' + award.id))?.amountCents === 108050 &&
      (await readCloud('absence', trip.id))?.kind === 'trip'
  )
  const wirePaper = await readCloud('checkin', 'submission.' + tracking.id)
  assert.equal(wirePaper.notes, undefined)
  assert.equal(wirePaper.connection, undefined)
  assert.equal(wirePaper.stages.length, 2)
  for (const grant of olderGrants)
    assert.equal((await readCloud('checkin', 'stipend.' + grant.id)).receivedOn, grant.receivedOn)
  const press = (name) => window.getByRole('button', { name, exact: true }).click()
  const capture = async (name) => {
    await window.waitForTimeout(310)
    await window.screenshot({ path: join(root, name + '.png'), animations: 'disabled' })
  }
  window.on('pageerror', (error) => console.log('Desktop renderer:', error.message))
  await capture('daily-entry')
  await press('英语学习')
  await window.getByText('今日词单', { exact: true }).waitFor()
  await capture('english-dashboard')
  await press('开始学习')
  await window.getByText('address', { exact: true }).first().waitFor()
  await capture('english-card')
  if (process.platform === 'win32') {
    const pcm = await invoke('englishAudio', 'address a concern')
    const bytes = Buffer.from(pcm, 'base64')
    assert.ok(bytes.length > 4000 && bytes.some((n) => n !== 0))
    await desktop.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.setAudioMuted(true)
    })
    await press('朗读 address')
    await window.locator('.en-ipa .en-voice[data-speech=talk]').waitFor()
    await window.locator('.en-ipa .en-voice[data-speech=idle]').waitFor()
    console.log('Windows offline English speech: local synthesis and muted player completed.')
  }
  const answerIndex = (
    await window.locator('.en-answers button span:nth-child(2)').allTextContents()
  ).indexOf('处理，应对')
  assert.ok(answerIndex >= 0)
  await window.keyboard.press(String(answerIndex + 1))
  await window.locator('.en-follow[data-right=true]').waitFor()
  await window.keyboard.press('Enter')
  await window.getByRole('heading', { name: 'novel', exact: true }).waitFor()
  await press('关闭英语学习')
  await until(async () => (await readCloud('checkin', 'english.cet6'))?.words.address?.seen === 1)
  site = await preview({
    configFile: 'vite.mobile.config.ts',
    build: { outDir: resolve(process.env.MOBILE_DIST || 'out-mobile') },
    preview: { host: '127.0.0.1', port: 5189, strictPort: false }
  })
  browser = await chromium.launch({ headless: true, channel: 'msedge' })
  const mobile = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 }
  })
  mobile.setDefaultTimeout(10000)
  await mobile.route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (!url.hostname.endsWith('.supabase.co')) return route.abort()
    return route.fulfill({ json: await bridge(url, request.postData()) })
  })
  const button = (name) => mobile.getByRole('button', { name, exact: true }).click()
  await mobile.goto(site.resolvedUrls.local[0])
  await mobile.getByLabel('同步账号邮箱').fill(credentials.email)
  await mobile.getByLabel('密码', { exact: true }).fill(credentials.password)
  await button('登录')
  await button('更新')
  await button('英语学习')
  await button('继续第 1 轮')
  assert.equal(await mobile.locator('.en-term').innerText(), 'novel')
  await button('跳过此词')
  await mobile.locator('.en-undo').waitFor()
  await button('关闭英语学习')
  assert.equal((await readCloud('checkin', 'english.cet6')).words.novel, undefined)
  await mobile.getByText(task.title, { exact: true }).click()
  await mobile.getByLabel('计划日期').fill(date(1))
  await mobile.getByLabel('开始时间').fill('14:00')
  await mobile.getByLabel('结束时间').fill('15:30')
  await button('保存任务')
  assert.equal((await readCloud('task', task.id)).scheduledDate, date(0))
  await button('打卡')
  await button('历史记录')
  await mobile.getByLabel('打卡日历跳转日期').fill(prior.date)
  await button('编辑 ' + prior.date + ' 20:00 打卡')
  await mobile.getByLabel('结束时间').fill('00:15')
  await mobile.getByLabel('结束于次日').check()
  await button('保存打卡')
  await mobile.getByLabel('打卡日历跳转日期').fill(trip.startDate)
  await button('编辑出差 ' + trip.startDate)
  await mobile.getByRole('dialog').getByRole('button', { name: '请假', exact: true }).click()
  await button('保存请假')
  await button('津贴')
  await button('科研津贴')
  await mobile.getByText('助研津贴', { exact: true }).click()
  await mobile.getByLabel('到账金额（元）').fill('1350.65')
  await button('保存津贴')
  await mobile.getByText('+1,350.65', { exact: true }).waitFor()
  await button('同步与账号')
  await mobile.getByText('本机科研津贴 9 笔 · 论文投稿 1 篇', { exact: true }).waitFor()
  await button('返回')
  await button('投稿')
  await button('展开投稿 ' + tracking.title)
  await button('更新进度')
  await button('Under review')
  await mobile.getByLabel('返修截止日（选填）').fill(date(10))
  await button('保存进度')
  await mobile.locator('.stage-rail').getByText('Under review', { exact: true }).waitFor()
  assert.equal((await readCloud('checkin', 'submission.' + tracking.id)).stages.length, 2)
  assert.equal((await readCloud('checkin', 'stipend.' + award.id)).amountCents, 108050)
  assert.equal((await readCloud('checkin', prior.id)).durationMinutes, 90)
  await button('更新')
  await until(
    async () =>
      (await readCloud('checkin', prior.id)).durationMinutes === 255 &&
      (await readCloud('checkin', 'submission.' + tracking.id)).stages.length === 3 &&
      (await readCloud('task', task.id)).scheduledDate === date(1) &&
      (await readCloud('checkin', 'stipend.' + award.id)).amountCents === 135065
  )
  const updated = await invoke('cloudSyncNow')
  const eng = await invoke('englishProgress')
  assert.equal(eng.words.address.seen, 1)
  assert.equal(eng.words.novel.skipped, true)
  assert.equal(eng.plan.ids.length, 10)
  assert.deepEqual(updated.research, { stipends: 9, submissions: 1 })
  const manuscript = (await invoke('submissionsSnapshot')).submissions.find(
    (row) => row.id === tracking.id
  )
  assert.equal(manuscript.currentStage, 'Under review')
  assert.equal(manuscript.revisionDueDate, date(10))
  assert.equal(manuscript.notes, '仅电脑可见')
  assert.equal(manuscript.reminderEnabled, false)
  assert.equal(manuscript.reminderDays, 6)
  assert.equal(manuscript.stages[0].id, tracking.stages[0].id)
  assert.equal(
    manuscript.stages[2].id,
    (await readCloud('checkin', 'submission.' + tracking.id)).stages[2].id
  )
  await invoke('updateSubmissionProgress', tracking.id, {
    stages: [
      ...manuscript.stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn })),
      { name: 'Review completed', occurredOn: date(0) }
    ]
  })
  await until(
    async () => (await readCloud('checkin', 'submission.' + tracking.id)).stages.length === 4
  )
  await button('更新')
  await mobile.locator('.stage-rail').getByText('Review completed', { exact: true }).waitFor()
  // The headline and date are already known. Only the history dialog reveals
  // the two missing milestones, including one on the day of submission.
  const detailId = '11111111-2222-4333-8444-555555555555'
  await desktop.evaluate(
    ({ session }, { paper, detailId, first, middle, last }) => {
      globalThis.historyRequests = 0
      session.fromPartition('persist:submission-' + paper).protocol.handle('https', () => {
        globalThis.historyRequests++
        const head = `<div data-test="current-status-headline">Current status</div><time data-test="current-status-last-update-date" datetime="${last}"></time>
        <div data-test="progress-bar-item" aria-current="step">Review completed</div><dl><dt>Submission ID</dt><dd>${detailId}</dd></dl>`
        const body = [
          ['Submission received', first],
          ['Technical check passed', first],
          ['With editor', first],
          ['Reviewer invited', middle],
          ['Under review', last],
          ['Review completed', last]
        ]
          .map(
            ([name, day]) =>
              `<tr><td>${name}</td><td><time datetime="${day}">${day}</time></td></tr>`
          )
          .join('')
        return new Response(
          head + '<dialog><h2>Submission history</h2><table>' + body + '</table></dialog>',
          { headers: { 'Content-Type': 'text/html' } }
        )
      })
    },
    { paper: tracking.id, detailId, first: date(-36), middle: date(-18), last: date(0) }
  )
  const requestId = 'journal.' + tracking.id
  assert.equal(await readCloud('checkin', requestId), undefined)
  await button('同步期刊')
  await until(async () => !!(await readCloud('checkin', requestId)))
  await invoke('cloudSyncNow')
  const initialReader = await findReader(desktop)
  await mobile.locator('.journal-pull').getByText(/电脑已打开识别窗口/).waitFor()
  await initialReader.evaluate(()=>window.journal.send({action:'cancel'})).catch(()=>{})
  await mobile.locator('.journal-pull').getByText(/电脑已关闭识别窗口/).waitFor()
  assert.equal(await desktop.evaluate(() => globalThis.historyRequests), 0)
  assert.equal((await readCloud('checkin', 'submission.' + tracking.id)).stages.length, 4)
  await invoke('saveSubmissionConnection', tracking.id, {
    url: 'https://submission.springernature.com/submission-details/' + detailId,
    email: 'example@example.test'
  })
  await button('同步期刊')
  await until(async () => (await readCloud('checkin', requestId)).state === 'requested')
  await invoke('cloudSyncNow')
  await mobile
    .locator('.journal-pull')
    .getByText(/已补入 2 条进度/)
    .waitFor()
  const expectedNames = [
    'Submission received',
    'Technical check passed',
    'With editor',
    'Reviewer invited',
    'Under review',
    'Review completed'
  ]
  assert.deepEqual(await mobile.locator('.stage-rail .stage-name').allTextContents(), expectedNames)
  const journal = await readCloud('checkin', 'submission.' + tracking.id)
  assert.equal(journal.connection, undefined)
  assert.equal(journal.stages[0].id, tracking.stages[0].id)
  assert.deepEqual(
    journal.stages.map((s) => s.name),
    expectedNames
  )
  assert.equal(
    JSON.stringify(await readCloud('checkin', requestId)).includes('example.test'),
    false
  )
  await mobile.screenshot({ path: join(root, 'journal-phone.png') })
  await press('论文投稿')
  await window.getByText('Technical check passed', { exact: true }).first().waitFor()
  const appearance = async (theme) => {
    await window
      .locator('.appearance-switch button')
      .nth(theme === 'dark' ? 2 : 0)
      .click()
    await window.waitForFunction((value) => document.documentElement.dataset.theme === value, theme)
  }
  await appearance('light')
  await capture('journal-desktop')
  await appearance('dark')
  await capture('journal-desktop-dark')
  await appearance('light')
  await invoke('cloudSyncNow')
  assert.equal(await desktop.evaluate(() => globalThis.historyRequests), 1)
  await button('同步期刊')
  await until(async () => (await readCloud('checkin', requestId)).state === 'requested')
  await invoke('cloudSyncNow')
  await mobile
    .locator('.journal-pull')
    .getByText(/进度已对齐/)
    .waitFor()
  assert.equal(await desktop.evaluate(() => globalThis.historyRequests), 2)
  assert.deepEqual((await readCloud('checkin', 'submission.' + tracking.id)).stages, journal.stages)
  assert.equal((await invoke('submissionsSnapshot')).submissions[0].notes, '仅电脑可见')
  await invoke('saveAssistantSettings',{provider:'custom',model:'期刊识别测试',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1'})
  await button('新投稿')
  await button('请电脑 AI 识别期刊网页')
  const importRequest=async()=> (await db.query("select payload from research_sync_records where payload ->> 'mode' = 'import'")).rows[0]?.payload
  await until(async()=>!!(await importRequest()))
  await invoke('cloudSyncNow')
  const reader=await findReader(desktop)
  await mobile.getByText(/电脑已打开识别窗口/).waitFor()
  await mobile.screenshot({path:join(root,'phone-waiting.png')})
  // Keep the same request if the phone is locked while the user checks the page.
  await mobile.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await reader.getByRole('button',{name:'粘贴全文'}).click()
  await reader.getByLabel('期刊网页正文').fill(pastedText)
  await reader.getByRole('button',{name:'AI 识别整页'}).click()
  await reader.locator('.reading-row').first().waitFor()
  assert.equal(await reader.locator('.reading-row').count(),article.stages.length)
  await reader.getByRole('button',{name:'保存并传回手机'}).click()
  await until(async()=>(await importRequest())?.state==='ready')
  await mobile.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await mobile.getByText(article.title,{exact:true}).first().waitFor()
  await mobile.locator('.stage-rail .stage-name').last().waitFor()
  const imported=await importRequest()
  assert.equal(imported.state,'ready')
  const full=await readCloud('checkin','submission.'+imported.id.slice('journal.'.length))
  assert.equal(full.title,article.title)
  assert.equal(full.journal,article.journal)
  assert.equal(full.manuscriptId,article.manuscriptId)
  assert.equal(full.revisionDueDate,article.revisionDueDate)
  assert.deepEqual(full.stages.map(({name,occurredOn})=>({name,occurredOn})),article.stages)
  assert.deepEqual(await mobile.locator('.stage-rail .stage-name').allTextContents(),article.stages.map(s=>s.name))
  await mobile.screenshot({path:join(root,'returned-paper.png')})
  console.log('PASS phone import, desktop reader opened, verified and returned complete manuscript history')
  console.log(
    'Paired journal: phone request, desktop history, same-day order, repeat without duplicates, no account data in progress.'
  )
  await press('研究计划')
  const snapshot = await invoke('desktopTasks')
  const report = await invoke('researchReport')
  assert.equal(snapshot.tasks.length, 1)
  assert.equal(snapshot.tasks[0].id, task.id)
  assert.equal(snapshot.tasks[0].scheduledDate, date(1))
  assert.equal(snapshot.tasks[0].startTime, '14:00')
  assert.equal(snapshot.tasks[0].endTime, '15:30')
  assert.equal(report.checkins[0].id, prior.id)
  assert.equal(report.checkins[0].durationMinutes, 255)
  assert.equal(report.absences.length, 1)
  assert.equal(report.absences[0].kind, 'leave')
  assert.equal(report.stipends.length, 9)
  const savedAward = report.stipends.find((row) => row.id === award.id)
  assert.equal(savedAward.amountCents, 135065)
  assert.equal(savedAward.notes, '项目资助')
  await invoke('deleteStipend', award.id)
  await window.locator('.planner-nav button').filter({ hasText: '日历' }).click()
  await window.locator('.calendar-view-controls .en-entry').waitFor()
  await capture('calendar-entry')
  await press('英语学习')
  await press('继续第 1 轮')
  assert.equal(await window.locator('.en-term').innerText(), 'yield')
  await press('关闭英语学习')
  console.log(
    'CET6: calendar and daily entries, keyboard answers, manual sync, skip, refill and resume verified across clients.'
  )
  if ((await window.locator('.calendar-day-heading').count()) === 1)
    await window.locator('.calendar-day-heading').first().click()
  if (!(await window.locator('[data-date="' + date(1) + '"]').count()))
    await window.getByRole('button', { name: '下一时段' }).click()
  await window
    .locator('[data-date="' + date(1) + '"] .schedule-block')
    .filter({ hasText: task.title })
    .waitFor()
  await invoke('updateTask', task.id, { startTime: '13:15', title: '整理实验图表' })
  await until(async () => (await readCloud('task', task.id)).startTime === '13:15')
  await button('日程')
  await button('更新')
  await mobile.getByLabel('日程日历跳转日期').fill(date(1))
  await mobile.getByText('整理实验图表', { exact: true }).waitFor()
  await mobile.getByText('13:15', { exact: true }).waitFor()
  await button('津贴')
  assert.equal(await mobile.getByText('助研津贴', { exact: true }).count(), 0)
  console.log(
    'Paired clients passed: 9 existing and new grants, two-way manuscript timeline, private desktop fields, manual mobile update, calendar, overnight correction, trips/leave and deletion through init.sql.'
  )
} catch (error) {
  if (desktop)
    await (
      await desktop.firstWindow()
    )
      .screenshot({ path: join(root, 'desktop-error.png') })
      .catch(() => {})
  throw error
} finally {
  await browser?.close()
  await site?.close()
  await desktop?.close()
  server.close()
  await db.close()
}
