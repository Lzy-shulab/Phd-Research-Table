import { _electron as electron } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const directory = resolve(`test-results/mobile-sync/desktop-${Date.now()}`)
mkdirSync(directory, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: resolve(directory, 'profile'), WORKBENCH_DISABLE_WIDGET_AUTO: '1', WORKBENCH_DISABLE_GPU_AUTO: '1', WORKBENCH_DISABLE_CODEX_AUTO: '1', WORKBENCH_DISABLE_ARXIV_AUTO: '1', WORKBENCH_DISABLE_METADATA_AUTO: '1', WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1', WORKBENCH_DISABLE_NOTIFICATIONS: '1' }
delete env.ELECTRON_RUN_AS_NODE
const exe = process.env.WORKBENCH_TEST_EXECUTABLE || process.argv.slice(2).find(arg => !arg.startsWith('--'))
const app = exe ? await electron.launch({ executablePath: resolve(exe), args: ['--workbench'], env }) : await electron.launch({ args: ['.', '--workbench'], env })
try {
  await app.evaluate(() => {
    globalThis.mobileTestCloud = new Map()
    const user = { id: '10000000-0000-4000-8000-000000000001', email: 'desktop-test@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
    const jwt = Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url')
    const session = { access_token: `eyJhbGciOiJIUzI1NiJ9.${jwt}.test`, refresh_token: 'test-refresh-token', expires_in: 3600, token_type: 'bearer', user }
    globalThis.fetch = async (input, options) => {
      const url = new URL(String(input))
      if (url.hostname !== 'ddaetdqyownwtsoyazsf.supabase.co') throw new Error('External requests disabled for this test')
      const json = value => new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url.pathname.includes('/auth/v1/token')) return json(session)
      if (url.pathname.includes('/auth/v1/user')) return json(user)
      if (url.pathname.includes('/auth/v1/logout')) return json({})
      if (url.pathname.includes('/rpc/research_sync_write')) {
        const request = JSON.parse(options.body), key = `${request.p_kind}:${request.p_id}`, old = globalThis.mobileTestCloud.get(key)
        if ((old?.revision ?? 0) !== request.p_base_revision) return json({ applied: false, record: old })
        const record = { kind: request.p_kind, record_id: request.p_id, payload: request.p_payload, revision: request.p_base_revision + 1, updated_at: new Date().toISOString() }
        globalThis.mobileTestCloud.set(key, record); return json({ applied: true, record })
      }
      if (url.pathname.endsWith('/research_sync_records')) return json([...globalThis.mobileTestCloud.values()].filter(row => row.kind === url.searchParams.get('kind').slice(3)))
      throw new Error(`Unexpected cloud route ${url.pathname}`)
    }
  })
  const page = await app.firstWindow()
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.locator('.app-shell').waitFor({ timeout: 60000 })
  const taskId = await page.evaluate(async () => {
    const project = await window.workbench.createProject({ name: '隔离同步测试', description: '', colorKey: 'sage' }); if (!project.ok) throw new Error(project.error.message)
    const task = await window.workbench.createTask({ title: '电脑创建的任务', projectId: project.data.id }); if (!task.ok) throw new Error(task.error.message)
    return task.data.id
  })
  await page.getByRole('navigation', { name: '科研工作空间' }).getByRole('button', { name: '设置', exact: true }).click()
  const panel = page.locator('.cloud-sync-settings')
  await panel.getByLabel('同步账号邮箱').fill('desktop-test@example.test')
  await panel.getByLabel('密码', { exact: true }).fill('isolated-test-password')
  await panel.getByRole('button', { name: '登录并同步', exact: true }).click()
  await panel.getByText('desktop-test@example.test', { exact: true }).waitFor()
  await page.waitForFunction(async () => { const state = await window.workbench.cloudSyncStatus(); return state.ok && !state.data.busy && Boolean(state.data.lastSyncedAt) })
  assert.equal(await app.evaluate((_app, id) => globalThis.mobileTestCloud.get(`task:${id}`).payload.title, taskId), '电脑创建的任务')
  await app.evaluate((_app, id) => { const record = globalThis.mobileTestCloud.get(`task:${id}`); record.payload.title = '手机修改后的任务'; record.revision++ }, taskId)
  await panel.getByRole('button', { name: '立即同步', exact: true }).click()
  await page.waitForFunction(async id => { const state = await window.workbench.bootstrap(); return state.ok && state.data.tasks.find(task => task.id === id)?.title === '手机修改后的任务' }, taskId)
  assert.equal(await page.evaluate(async () => { const state = await window.workbench.cloudSyncStatus(); return state.ok && !state.data.error && state.data.conflicts.length === 0 }), true)
  await panel.scrollIntoViewIfNeeded()
  await page.screenshot({ path: resolve(directory, 'desktop-sync.png'), animations: 'disabled' })
  await panel.getByRole('button', { name: '退出登录', exact: true }).click()
  await panel.getByRole('button', { name: '登录并同步', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Desktop: isolated login, upload, phone-to-desktop import, settings and logout passed.')
  console.log('Screenshot:', resolve(directory, 'desktop-sync.png'))
} finally { await app.close() }
