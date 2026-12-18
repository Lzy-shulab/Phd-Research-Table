import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'

const directory = resolve(process.env.WORKBENCH_SYNC_TEST_OUTPUT || 'test-results/submission-sync', process.env.WORKBENCH_TEST_EXECUTABLE ? 'packaged' : 'development')
mkdirSync(directory, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: join(directory, `profile-${Date.now()}`), WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1', WORKBENCH_DISABLE_GPU_AUTO: '1', WORKBENCH_DISABLE_ARXIV_AUTO: '1', WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1', WORKBENCH_DISABLE_NOTIFICATIONS: '1' }
delete env.ELECTRON_RUN_AS_NODE
const executablePath = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(executablePath ? { executablePath: resolve(executablePath), args: ['--workbench'], env } : { args: ['.', '--workbench'], env })
const unwrap = value => { assert.equal(value.ok, true, JSON.stringify(value)); return value.data }
const errors = []
try {
  const page = await app.firstWindow()
  page.on('pageerror', error => errors.push(error.message))
  await page.waitForFunction(() => !!window.workbench)
  await app.evaluate(({ BrowserWindow }) => { const win = BrowserWindow.getAllWindows().find(win => win.webContents.getURL().includes('index.html')); win.setContentSize(1440, 940); win.webContents.setBackgroundThrottling(false) })
  const submission = unwrap(await page.evaluate(() => window.workbench.createSubmission({ title: 'Vision-based heritage research', journal: 'npj Heritage Science', manuscriptId: '11111111-2222-4333-8444-555555555555', stages: [{ name: 'Submission received', occurredOn: '2026-11-11' }], revisionDueDate: null, reminderEnabled: false, reminderDays: 3, notes: 'Keep these research notes.' })))
  await app.evaluate(({ session }, id) => {
    globalThis.__submissionFixtureMode = 'success'
    globalThis.__submissionFixtureDate = '2026-11-13'
    const html = () => `<span data-test="current-status-headline">Current status</span><time datetime="${globalThis.__submissionFixtureDate}" data-test=current-status-last-update-date>13 November 2026</time><h1 data-current-step-description>Editor assessing your submission</h1><li aria-current="step" data-test="progress-bar-item"><p>With editor<span class="u-visually-hidden">- in progress</span></p></li><dl><dt>Title</dt><dd>Vision-based heritage research</dd><dt>Journal</dt><dd>npj Heritage Science</dd><dt>Submission ID</dt><dd>11111111-2222-4333-8444-555555555555</dd></dl><dialog><h2>Submission history</h2>
    <table><tbody>
      <tr><td>Submission received</td><td><time datetime="2026-11-11">11 Nov 2026</time></td></tr>
      <tr><td>Technical check</td><td>11 Nov 2026</td></tr>
      <tr><td>Ready for editorial assignment</td><td>12 Nov 2026</td></tr>
      <tr><td>Editor assigned</td><td>13 Nov 2026</td></tr>
    </tbody></table></dialog>`
    session.fromPartition(`persist:submission-${id}`).protocol.handle('https', () => new Response(globalThis.__submissionFixtureMode === 'success' ? html() : 'Unavailable', { status: globalThis.__submissionFixtureMode === 'success' ? 200 : 503, headers: { 'Content-Type': 'text/html' } }))
  }, submission.id)
  await page.getByRole('navigation', { name: '科研工作空间' }).getByRole('button', { name: '论文投稿', exact: true }).click()
  await page.getByRole('heading', { name: 'Vision-based heritage research', exact: true }).waitFor()
  await page.getByRole('button', { name: '连接投稿网站', exact: true }).click()
  await page.getByLabel('稿件详情页链接', { exact: true }).fill('https://submission.springernature.com/submission-details/11111111-2222-4333-8444-555555555555')
  await page.getByLabel('投稿网站登录邮箱', { exact: true }).fill('author@example.com')
  await page.getByLabel('投稿网站密码', { exact: true }).fill('fixture-password')
  await page.screenshot({ path: join(directory, 'main-settings.png') })
  await page.getByRole('button', { name: '保存并查询', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  let current = unwrap(await page.evaluate(() => window.workbench.submissionsSnapshot())).submissions[0]
  assert.equal(current.currentStage, 'With editor')
  assert.deepEqual(current.stages.map(s=>s.name),['Submission received','Technical check','Ready for editorial assignment','Editor assigned','With editor'])
  assert.equal(current.stages[0].id, submission.stages[0].id)
  assert.equal(current.submittedDate,'2026-11-11')
  assert.equal(current.connection.remoteStatus, 'With editor')
  const manualBefore = current.stages
  await app.evaluate(() => { globalThis.__submissionFixtureDate = '2026-11-14' })
  unwrap(await page.evaluate(id => window.workbench.refreshSubmissionStatus(id), submission.id))
  current = unwrap(await page.evaluate(() => window.workbench.submissionsSnapshot())).submissions[0]
  assert.equal(current.currentStage, 'With editor')
  assert.equal(current.stages.at(-1).occurredOn, '2026-11-14')
  assert.deepEqual(current.stages.slice(0, manualBefore.length), manualBefore)
  unwrap(await page.evaluate(({ id, stages }) => window.workbench.updateSubmissionProgress(id, { stages }), { id: submission.id,
    stages: current.stages.map(({ id, name, occurredOn }, index) => ({ id, name: index === current.stages.length - 1 ? '编辑处理中（手动）' : name, occurredOn })) }))
  assert.equal(current.notes, 'Keep these research notes.')
  assert.equal(current.connection.hasPassword, true)
  assert.equal('passwordCipher' in current.connection, false)
  const stageCount = current.stages.length
  await page.getByRole('button', { name: '查询网站状态：Vision-based heritage research', exact: true }).click()
  await page.getByText('已对齐', { exact: false }).waitFor()
  current = unwrap(await page.evaluate(() => window.workbench.submissionsSnapshot())).submissions[0]
  assert.equal(current.stages.length, stageCount)
  const lastSuccess = current.connection.lastCheckedAt
  assert.equal(current.currentStage, '编辑处理中（手动）')
  await page.screenshot({ path: join(directory, 'main.png') })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(win => win.webContents.getURL().includes('index.html')).setContentSize(1100, 720))
  await page.screenshot({ path: join(directory, 'main-compact.png') })
  await app.evaluate(() => { globalThis.__submissionFixtureMode = 'failure' })
  const failure = await page.evaluate(id => window.workbench.refreshSubmissionStatus(id), submission.id)
  assert.equal(failure.ok, false)
  current = unwrap(await page.evaluate(() => window.workbench.submissionsSnapshot())).submissions[0]
  assert.equal(current.stages.length, stageCount)
  assert.equal(current.connection.lastCheckedAt, lastSuccess)
  assert.equal(current.connection.state, 'error')
  await app.evaluate(() => { globalThis.__submissionFixtureMode = 'success' })
  unwrap(await page.evaluate(id => window.workbench.refreshSubmissionStatus(id), submission.id))
  unwrap(await page.evaluate(() => window.workbench.openDesktopPanel('submissions')))
  let widget
  for (let i = 0; i < 40; i++) { widget = app.windows().find(p => p.url().includes('widget.html')); if (widget) break; await new Promise(r => setTimeout(r, 100)) }
  assert.ok(widget)
  widget.on('pageerror', error => errors.push(error.message))
  await widget.getByRole('button', { name: '网站设置', exact: true }).waitFor()
  await widget.screenshot({ path: join(directory, 'widget.png') })
  await widget.getByRole('button', { name: '网站设置', exact: true }).click()
  await widget.getByRole('dialog', { name: '投稿网站设置' }).waitFor()
  assert.equal(await widget.getByLabel('投稿网站密码', { exact: true }).inputValue(), '')
  await widget.screenshot({ path: join(directory, 'widget-settings.png') })
  await widget.getByRole('button', { name: '保存并查询', exact: true }).click()
  await widget.getByRole('dialog').waitFor({ state: 'hidden' })
  unwrap(await page.evaluate(() => window.workbench.createSubmission({ title: 'Editorial Manager setup', journal: 'Pattern Recognition', manuscriptId: 'PR-D-26-00001', stages: [], revisionDueDate: null, reminderEnabled: false, reminderDays: 3, notes: '' })))
  await widget.getByRole('button', { name: '连接投稿网站', exact: true }).click()
  await widget.getByRole('dialog', { name: '投稿网站设置' }).waitFor()
  assert.equal(await widget.getByLabel('稿件详情页链接', { exact: true }).inputValue(), 'https://www.editorialmanager.com/pr/Default.aspx')
  await widget.getByText('Elsevier 登录邮箱', { exact: true }).waitFor()
  await widget.screenshot({ path: join(directory, 'widget-editorial-settings.png') })
  await widget.getByRole('button', { name: '返回论文投稿', exact: true }).click()
  assert.deepEqual(errors, [])
  writeFileSync(join(directory, 'result.json'), JSON.stringify({ passed: true, stageCount, errorPreservesHistory: true, passwordNotExposed: true, screenshots: 6 }, null, 2))
  console.log('SUBMISSION_SYNC_SMOKE_OK')
} finally { await app.close() }
