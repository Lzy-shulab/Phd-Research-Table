import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const option = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3)
const executable = resolve(option('executable') || 'release/win-unpacked/PhD 科研工作台.exe')
const output = resolve(option('output') || 'test-results/notice-latest')
const profile = join(output, `isolated-data-${Date.now()}`)
mkdirSync(profile, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: profile, WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1', WORKBENCH_DISABLE_ARXIV_AUTO: '1', WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1', WORKBENCH_DISABLE_NOTIFICATIONS: '1' }
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({ executablePath: executable, args: ['--desktop-widget'], env })
app.context().setDefaultTimeout(15000)
const errors = []
try {
  let rail
  for (let attempt = 0; attempt < 150 && !rail; attempt++) {
    rail = app.windows().find(page => page.url().includes('rail.html'))
    if (!rail) await new Promise(resolveWait => setTimeout(resolveWait, 100))
  }
  assert.ok(rail, 'Desktop rail opened')
  rail.on('pageerror', error => errors.push(error.message))
  await rail.locator('#workbench').waitFor()

  const databasePath = join(profile, 'workbench.sqlite')
  const db = new DatabaseSync(databasePath)
  db.prepare('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('desktop.notices', JSON.stringify({ events: [
    { id: 'cpolar:100', kind: 'cpolar', title: 'Cpolar 已更新', detail: 'old.example:100', at: 100 },
    { id: 'cpolar:200', kind: 'cpolar', title: 'Cpolar 更新失败', detail: '暂时离线', at: 200 },
    { id: 'cpolar:300', kind: 'cpolar', title: 'Cpolar 已更新', detail: 'new.example:300', at: 300 }
  ], receipts: {} }))
  db.close()

  const initial = await rail.evaluate(() => window.workbench.widgetSnapshot())
  assert.equal(initial.ok, true, JSON.stringify(initial))
  assert.deepEqual(initial.data.notices.map(item => item.id), ['cpolar:300'])
  const refreshed = await rail.evaluate(opacity => window.workbench.updateWidgetPreferences({ glassOpacity: opacity }), initial.data.preferences.glassOpacity)
  assert.equal(refreshed.ok, true, JSON.stringify(refreshed))

  const visible = rail.locator('.rail-notice:not([hidden])')
  await visible.getByText('new.example:300', { exact: true }).waitFor()
  assert.equal(await visible.count(), 1)
  assert.equal(await visible.getByText('old.example:100', { exact: true }).count(), 0)
  await rail.screenshot({ path: join(output, 'latest-cpolar-notice.png'), scale: 'css' })
  await visible.getByRole('button', { name: '确认收到 Cpolar 已更新', exact: true }).click()
  await rail.waitForFunction(async () => {
    const result = await window.workbench.widgetSnapshot()
    return result.ok && result.data.notices.length === 0
  })
  assert.deepEqual(errors, [])

  const saved = new DatabaseSync(databasePath, { readOnly: true })
  const row = saved.prepare('SELECT value FROM app_settings WHERE key = ?').get('desktop.notices')
  saved.close()
  assert.deepEqual(JSON.parse(row.value).events, [])
  writeFileSync(join(output, 'result.json'), JSON.stringify({ latestOnly: true, acknowledgedOnce: true, errors }, null, 2))
  console.log('PASS latest Cpolar state replaces the backlog and one acknowledgement clears it')
} finally {
  await app.close()
}
