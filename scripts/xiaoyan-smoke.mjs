// A real Electron workbench + touch browser share an in-memory sync account.
// --live-codex only sends the two fixture questions to the signed-in local CLI.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, _electron as electron } from 'playwright'
import { preview } from 'vite'

const live = process.argv.includes('--live-codex')
const path = resolve('test-results/xiaoyan', (live ? 'live-' : 'ui-') + Date.now())
mkdirSync(path, { recursive: true })
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(path, 'profile'),
  WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1'
}
delete env.ELECTRON_RUN_AS_NODE
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const site = await preview({
  configFile: 'vite.mobile.config.ts',
  build: { outDir: resolve(process.env.MOBILE_DIST ?? 'out-mobile') },
  preview: { host: '127.0.0.1', port: 5192, strictPort: false }
})
const errors = []
let app, browser, desk, phone
const capture = async (page, name) => {
  await page.waitForTimeout(340)
  await page.screenshot({ path: join(path, name + '.png'), scale: 'css', animations: 'disabled' })
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const labels = (page, name) => page.getByLabel(name, { exact: true })
const taps = async (orb, n = 3) => {
  await orb.waitFor()
  await orb.tap({ trial: true })
  const { x, y, width, height } = await orb.boundingBox()
  for (let i = 0; i < n; i++) {
    if (i) await phone.waitForTimeout(105)
    await phone.touchscreen.tap(x + width / 2, y + height / 2)
  }
}
const wait = async (predicate, timeout = 12000) => {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (await predicate()) return
    await new Promise((done) => setTimeout(done, 90))
  }
  throw new Error('Timed out waiting for ' + predicate.toString().slice(0, 120))
}
try {
  app = await electron.launch(
    exe
      ? { executablePath: resolve(exe), args: ['--workbench'], env }
      : { args: ['.', '--workbench'], env }
  )
  desk = await app.firstWindow()
  desk.setDefaultTimeout(14000)
  desk.on('pageerror', (e) => errors.push(e.message))
  await desk.getByRole('heading', { name: '今日计划', exact: true }).waitFor()
  await app.evaluate(({ BrowserWindow, ipcMain }, live) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(1320, 840)
    win.webContents.setBackgroundThrottling(false)
    win.showInactive()
    const cloud = new Map()
    const user = {
      id: '01234567-89ab-4000-8000-000000000001',
      email: 'phone@example.test',
      role: 'authenticated',
      aud: 'authenticated',
      created_at: new Date().toISOString(),
      app_metadata: {},
      user_metadata: {}
    }
    const claims = Buffer.from(
      JSON.stringify({ sub: user.id, exp: Date.now() / 1000 + 3600, role: user.role })
    ).toString('base64url')
    const session = {
      access_token: 'eyJhbGciOiJIUzI1NiJ9.' + claims + '.test',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user
    }
    globalThis.chatTraffic = []
    globalThis.hub = (url, body) => {
      const { pathname, searchParams } = new URL(url)
      if (pathname.endsWith('/auth/v1/token')) return session
      if (pathname.endsWith('/auth/v1/user')) return user
      if (pathname.endsWith('/auth/v1/logout')) return {}
      if (pathname.endsWith('/research_sync_records')) {
        const id = searchParams.get('record_id')?.slice(3)
        return [...cloud.values()].filter((row) => !id || row.record_id === id)
      }
      if (pathname.endsWith('/rpc/research_sync_write')) {
        const {
          p_kind: kind,
          p_id: record_id,
          p_payload: payload,
          p_base_revision: base
        } = JSON.parse(body)
        const key = kind + ':' + record_id
        const old = cloud.get(key)
        if ((old?.revision ?? 0) !== base) return { applied: false, record: old }
        const record = {
          kind,
          record_id,
          payload,
          revision: base + 1,
          updated_at: new Date().toISOString()
        }
        if (record_id === 'journal.xiaoyan-v1') globalThis.chatTraffic.push(payload.packet)
        cloud.set(key, record)
        return { applied: true, record }
      }
      throw new Error('Unexpected route ' + pathname)
    }
    globalThis.fetch = async (input, options) =>
      new Response(JSON.stringify(globalThis.hub(String(input), options?.body)), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    const stub = (name, fn) => {
      ipcMain.removeHandler(name)
      ipcMain.handle(name, fn)
    }
    stub('workbench-codex:models', () => ({
      ok: true,
      data: [{ id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', efforts: ['high'] }]
    }))
    stub('workbench-codex:send', (event, { id, text }) => {
      event.sender.send('workbench-codex:event', {
        id,
        kind: 'message',
        text: '我来帮你梳理这项计划。',
        itemId: 'only'
      })
      globalThis.deskPrompt = text
      return { ok: true, data: { interrupted: false } }
    })
    if (!live) {
      const cp = process.getBuiltinModule('node:child_process')
      const { PassThrough } = process.getBuiltinModule('node:stream')
      const { EventEmitter } = process.getBuiltinModule('node:events')
      const original = cp.spawn
      cp.spawn = (file, args, options) => {
        if (args[0] !== 'app-server') return original(file, args, options)
        const child = Object.assign(new EventEmitter(), {
          stdin: new PassThrough(),
          stdout: new PassThrough(),
          stderr: new PassThrough()
        })
        const send = (data) => child.stdout.write(JSON.stringify(data) + '\n')
        child.kill = () => {
          child.emit('close', 0)
          child.stdout.end()
        }
        child.stdin.on('data', (line) => {
          const { method, id, params } = JSON.parse(line.toString())
          if (method === 'initialize') send({ id, result: {} })
          if (method === 'thread/start') {
            if (params.dynamicTools.length || !params.ephemeral || params.environments.length)
              throw new Error('Phone tools enabled')
            send({ id, result: { thread: { id: 'fixture' } } })
          }
          if (method === 'turn/start') {
            const second = params.input[0].text.includes('近期问答')
            const text = second
              ? '我们约好下午三点。'
              : '我是小研。我们约好**下午三点**讨论读书会。'
            send({ id, result: { turn: { id: 'turn' } } })
            send({
              method: 'item/agentMessage/delta',
              params: { threadId: 'fixture', itemId: 'reply', delta: text.slice(0, 4) }
            })
            setTimeout(() => {
              send({
                method: 'item/completed',
                params: { threadId: 'fixture', item: { type: 'agentMessage', text, id: 'reply' } }
              })
              send({
                method: 'turn/completed',
                params: { threadId: 'fixture', turn: { status: 'completed' } }
              })
            }, 1600)
          }
        })
        return child
      }
      process.getBuiltinModule('node:module').syncBuiltinESMExports()
    }
  }, live)
  const nav = (label) =>
    button(desk.getByRole('navigation', { name: '科研工作空间' }), label).click()
  const orb = desk.locator('.workspace-stage:not([inert]) .pal-button')
  await orb.click({ clickCount: 3, delay: 60 })
  await desk.locator('.codex-cli-status[data-state=ready]').waitFor()
  const chatField = labels(desk, '发给小研的消息')
  await wait(() => chatField.evaluate((el) => document.activeElement === el))
  await capture(desk, 'desktop-new')
  await chatField.fill('桌面草稿只在电脑上')
  await button(desk, '安排计划').click()
  const plan = labels(desk, '告诉小研你的计划')
  await plan.fill('明天下午三点准备组会材料')
  await capture(desk, 'desktop-plan')
  await button(desk, '研究对话').click()
  assert.equal(await chatField.inputValue(), '桌面草稿只在电脑上')
  await button(desk, '安排计划').click()
  assert.equal(await plan.inputValue(), '明天下午三点准备组会材料')
  await button(desk, '让小研添加').click()
  await desk.locator('.codex-answer').waitFor()
  assert.match(
    await app.evaluate(() => globalThis.deskPrompt),
    /添加计划.*\n明天下午三点准备组会材料/
  )
  assert.equal(await chatField.inputValue(), '桌面草稿只在电脑上')
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(1100, 700)
  )
  await button(desk, '深色模式').click()
  await desk.locator('html[data-theme=dark]').waitFor()
  await capture(desk, 'desktop-conversation')
  await nav('设置')
  await button(desk.getByRole('navigation', { name: '设置分类' }), '手机同步').click()
  const panel = desk.locator('.cloud-sync-settings')
  await labels(panel, '同步账号邮箱').fill('phone@example.test')
  await labels(panel, '密码').fill('isolated-test-password')
  await button(panel, '登录并同步').click()
  const permission = panel.getByRole('checkbox', { name: /允许手机上的小研/ })
  await permission.waitFor()
  assert.equal(await permission.isChecked(), true)
  await capture(desk, 'desktop-sync')
  console.log('PASS desktop entry, separate drafts, plan handoff and mobile setting')

  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1
  })
  let reads = 0,
    network = 0
  await context.route('https://*.supabase.co/**', async (route) => {
    const req = route.request()
    network++
    if (req.url().includes('research_sync_records') && !req.url().includes('record_id=eq.')) reads++
    const data = await app.evaluate(
      (_, args) => globalThis.hub(...args),
      [req.url(), req.postData()]
    )
    await route.fulfill({ json: data })
  })
  phone = await context.newPage()
  phone.setDefaultTimeout(12000)
  phone.on('pageerror', (error) => errors.push(error.message))
  await phone.goto(site.resolvedUrls.local[0])
  await labels(phone, '同步账号邮箱').fill('phone@example.test')
  await labels(phone, '密码').fill('isolated-test-password')
  await button(phone, '登录').tap()
  const little = phone.locator('.app-header .compact-companion')
  await little.waitFor()
  const initial = network
  await taps(little, 2)
  const chat = phone.getByRole('dialog', { name: '小研 AI' })
  assert.equal(await chat.count(), 0)
  await phone.waitForTimeout(650)
  await taps(little, 1)
  assert.equal(await chat.count(), 0)
  await taps(little, 2)
  await chat.waitFor()
  await capture(phone, 'phone-new')
  await button(chat, '带入今日日程').tap()
  const input = labels(chat, '发给小研的消息')
  assert.match(await input.inputValue(), /今天/)
  await input.fill('对话草稿')
  await phone.keyboard.press('Escape')
  await chat.waitFor({ state: 'hidden' })
  await button(phone, '新增任务').tap()
  await labels(phone, '任务名称').fill('编辑中的任务')
  await taps(phone.locator('.editor-header .compact-companion'))
  assert.equal(await input.inputValue(), '对话草稿')
  await phone.keyboard.press('Escape')
  assert.equal(await labels(phone, '任务名称').inputValue(), '编辑中的任务')
  await button(phone, '返回').tap()
  await button(phone, '英语学习').tap()
  await phone.locator('dialog.en-room[open]').waitFor()
  await taps(phone.locator('.en-room .compact-companion'))
  await chat.waitFor()
  await phone.keyboard.press('Escape')
  await chat.waitFor({ state: 'hidden' })
  assert.equal(await phone.locator('.en-room').isVisible(), true)
  await phone.keyboard.press('Escape')
  await phone.locator('.en-room').waitFor({ state: 'hidden' })
  await button(phone, '同步与账号').tap()
  await button(phone, '和小研对话').tap()
  await chat.waitFor()
  await button(chat, '返回').tap()
  await button(phone, '返回').tap()
  assert.equal(network, initial)
  await taps(little)
  await phone.setViewportSize({ width: 320, height: 640 })
  await phone.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await input.fill('')
  await capture(phone, 'phone-small')
  await phone.setViewportSize({ width: 393, height: 852 })
  console.log('PASS touch timing, offline entry, editor, English class, Android-sized views')
  const state = () => app.evaluate(() => globalThis.chatTraffic.at(-1)?.state)
  const sync = async () => {
    const status = await desk.evaluate(() => window.workbench.cloudSyncNow())
    assert.equal(status.ok, true)
    assert.equal(status.data.error, null)
  }
  const send = async (text) => {
    await input.fill(text)
    await button(chat, '发送给小研').tap()
  }
  await permission.uncheck()
  await send('请不要发出这句话')
  await wait(async () => (await state()) === 'hello')
  await sync()
  await chat.getByText(/电脑已关闭手机对话/).waitFor()
  await button(chat, '放回输入框').tap()
  assert.equal(await input.inputValue(), '请不要发出这句话')
  await permission.check()
  await button(chat, '新对话').tap()
  await send('等一下')
  await wait(async () => (await state()) === 'hello')
  await button(chat, '停止回复').tap()
  await chat.getByText('已停止回复').waitFor()
  assert.equal(await state(), 'closed')
  await button(chat, '新对话').tap()
  await send('你叫什么？我们约好下午三点讨论读书会，请用一句话复述名字和时间。')
  const replies = chat.locator('.chat-copy')
  await replies.first().waitFor({ timeout: 100000 })
  assert.match(await chat.locator('.phone-answer').first().innerText(), /小研/)
  assert.equal(await state(), 'closed')
  await send('我们约好的讨论时间是几点？请用一句话回答。')
  await replies.nth(1).waitFor({ timeout: 100000 })
  assert.match(await chat.locator('.phone-answer').nth(1).innerText(), /三|3|15/)
  await capture(phone, 'phone-conversation')
  assert.equal(await state(), 'closed')
  assert.equal(reads, 0)
  const traffic = await app.evaluate(() => globalThis.chatTraffic)
  assert.ok(traffic.some((p) => p.state === 'answer'))
  assert.doesNotMatch(JSON.stringify(traffic), /桌面草稿|小研|读书会|约好|编辑中的任务/)
  await button(chat, '返回').tap()
  await taps(little)
  assert.equal(await replies.count(), 2)
  await button(chat, '新对话').tap()
  assert.equal(await replies.count(), 0)
  await nav('小研 AI')
  assert.equal(await desk.locator('.codex-turn').count(), 1)
  assert.equal(await chatField.inputValue(), '桌面草稿只在电脑上')
  assert.deepEqual(errors, [])
  console.log(
    'PASS mobile off, stop, encrypted exchange, two-turn recall, reset, desktop isolation',
    live ? 'with local Codex' : 'with fixture CLI'
  )
} catch (error) {
  if (desk) await capture(desk, 'desk-error').catch(() => {})
  if (phone) await capture(phone, 'phone-error').catch(() => {})
  console.log('Page errors', errors)
  throw error
} finally {
  console.log('Views', path)
  await browser?.close()
  await app?.close()
  await site.close()
}
