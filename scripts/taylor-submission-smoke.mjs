import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const output = resolve('test-results/taylor-submission', String(Date.now()))
mkdirSync(output, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: join(output, 'profile'), WORKBENCH_DISABLE_WIDGET_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1', WORKBENCH_DISABLE_GPU_AUTO: '1', WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1', WORKBENCH_DISABLE_METADATA_AUTO: '1', WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1' }
delete env.ELECTRON_RUN_AS_NODE
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(exe ? { executablePath: resolve(exe), args: ['--workbench'], env } : { args: ['.', '--workbench'], env })
const page = await app.firstWindow()
app.context().setDefaultTimeout(14000)
const errors = []
app.on('window', p => p.on('pageerror', e => errors.push(e.message)))
const ok = result => { assert.ok(result.ok, result.error?.message); return result.data }
const button = (p, name) => p.getByRole('button', { name, exact: true })
const snapshot = async () => ok(await page.evaluate(() => window.workbench.submissionsSnapshot())).submissions[0]
const snap = async (p, name) => {
  await p.waitForTimeout(320)
  await p.screenshot({ path: join(output, name + '.png'), scale: 'css' })
}
const portalUrl = 'https://rp.tandfonline.com/dashboard/?routeType=default'
const title = 'Mapping trees across time with multi-season satellite observations and field surveys in high-density urban areas at multiple spatial scales'
try {
  console.log(output)
  await page.getByRole('heading', { name: '今日计划' }).waitFor()
  const item = ok(await page.evaluate(title => window.workbench.createSubmission({
    journal: 'GIScience & Remote Sensing', title, manuscriptId: '100000001',
    stages: [{ name: '手动登记', occurredOn: '2026-12-13' }], revisionDueDate: null, reminderEnabled: false, reminderDays: 3, notes: '保留这条备注'
  }), title))
  // Stub the isolated partition itself. No publisher request leaves this test.
  await app.evaluate(({ session }, { id, title: paperTitle }) => {
    const site = session.fromPartition('persist:submission-' + id)
    globalThis.taylorSample = 'initial'
    globalThis.taylorLoggedIn = false
    site.protocol.handle('https', request => {
      const html = text => new Response('<html lang="en"><body>' + text + '</body></html>', { headers: { 'Content-Type': 'text/html;charset=utf-8' } })
      const address = request.url
      if (address.startsWith('https://accounts.taylorfrancis.com/')) {
        if (address.endsWith('/authorized')) {
          globalThis.taylorLoggedIn = true
          return html('<script>location.replace("https://rp.tandfonline.com/dashboard/")</script>')
        }
        return html('<h1>Login to continue</h1><input type="text" id="inputEmail"><input type="password" id="inputPassword"><button id="loginBtn" onclick="if(document.querySelector(\'#inputPassword\').value) location.href=\'/authorized\'">Login</button>')
      }
      if (!address.startsWith('https://rp.tandfonline.com/')) return new Response('', { status: 403 })
      if (globalThis.taylorSample === 'verification') return html('Enter your verification code')
      if (globalThis.taylorSample === 'offline') return Response.error()
      if (!globalThis.taylorLoggedIn) return html('<script>location.replace("https://accounts.taylorfrancis.com/identity/")</script>')
      const card = (number, title, status, date) => `<li class="submission-list-item">
        <div class="submission-detail"><div class="detail submission-id"><label>Submission</label><span>${number}</span></div>
        <div class="detail title"><div class="info">${title}</div></div>
        <div class="detail journal"><div class="info">GIScience &amp; Remote Sensing</div></div>
        <div class="detail status"><span class="info">${status}</span></div>
        <div class="detail payment"><span>Quote Accepted</span></div></div>
        <ul class="submission-stage"><li class="step-progress-item completed-status"><span class="date">11 December 2026</span><span class="status">Submission Created</span></li>
        <li class="step-progress-item completed-status"><span class="date">11 December 2026</span><span class="status">Manuscript Submitted</span></li>
        <li class="step-progress-item completed-status"><span class="date">12 December 2026</span><span class="status">With Journal Administrator</span></li>
        <li class="step-progress-item current-status completed-status"><div class="date">${date}</div><div class="status">${status}</div></li></ul></li>`
      return html('<ul>' + card('100000008', paperTitle, 'Accepted', '14 December 2026')
        + card('100000001', paperTitle, globalThis.taylorSample === 'initial' ? 'With Journal Administrator' : 'Under Review',
          globalThis.taylorSample === 'initial' ? '12 December 2026' : '16 December 2026') + '</ul>')
    })
  }, { id: item.id, title })
  await button(page,'论文投稿').click()
  await button(page,'连接投稿网站').click()
  const input = page.getByLabel('稿件详情页链接', { exact:true })
  assert.equal(await input.inputValue(), portalUrl)
  await input.fill(portalUrl + '&_gl=fixture')
  await page.getByLabel('投稿网站登录邮箱', { exact:true }).fill('author@example.test')
  assert.equal(await input.inputValue(), portalUrl)
  await snap(page, 'website-settings')
  await page.getByLabel('投稿网站密码', { exact:true }).fill('fixture-only')
  await button(page,'保存并查询').click()
  await page.getByRole('dialog').waitFor({ state:'hidden' })
  const initial = await snapshot()
  assert.equal(initial.connection.remoteStatus, 'With Journal Administrator')
  assert.equal(initial.connection.remoteStatusDate, '2026-12-12')
  assert.equal(initial.connection.url, portalUrl)
  assert.equal(initial.connection.hasPassword, true)
  assert.equal(JSON.stringify(initial).includes('fixture-only'), false)
  assert.deepEqual(initial.stages.map(s=>s.name),['Manuscript Submitted','With Journal Administrator','手动登记'])
  assert.deepEqual(initial.stages[2],{...item.stages[0],position:2})
  assert.equal(initial.submittedDate,'2026-12-11')
  await page.locator('.submission-remote').getByText('With Journal Administrator').waitFor()
  await snap(page,'connected')
  console.log('PASS canonical portal, login, exact match, website status and preserved manual date')
  ok(await page.evaluate(()=>window.workbench.openDesktopPanel('submissions')))
  await page.waitForFunction(async()=> (await window.workbench.widgetSnapshot()).data?.visible)
  let panel
  await page.waitForTimeout(100)
  for (let i = 0; i < 60 && !panel; i++) {
    panel = app.windows().find(w => w.url().includes('widget.html'))
    if (!panel) await page.waitForTimeout(100)
  }
  assert.ok(panel, 'The submission panel did not open')
  await panel.locator('.submission-remote').getByText('With Journal Administrator').waitFor()
  await snap(panel,'panel')
  await button(panel,'网站设置').click()
  await panel.getByLabel('投稿网站密码',{exact:true}).waitFor()
  assert.equal(await panel.getByLabel('投稿网站密码',{exact:true}).inputValue(),'')
  await snap(panel,'panel-settings')
  await button(panel,'返回论文投稿').click()
  await app.evaluate(()=>{ globalThis.taylorSample='next' })
  await button(panel,'查询网站状态：' + title).click()
  await page.locator('.submission-remote').getByText('Under Review').waitFor()
  const added = await snapshot()
  assert.equal(added.stages.length,4)
  assert.deepEqual(added.stages.slice(0,3),initial.stages)
  assert.equal(added.stages[3].occurredOn,'2026-12-16')
  assert.equal(added.notes,item.notes)
  const refresh = () => page.evaluate(id=>window.workbench.refreshSubmissionStatus(id),item.id)
  assert.equal(ok(await refresh()).changed,false)
  assert.equal((await snapshot()).stages.length,4)
  console.log('PASS desktop refresh, shared date, no duplicate stages')
  await app.evaluate(()=>{globalThis.taylorSample='offline'})
  assert.equal((await refresh()).ok,false)
  assert.equal((await snapshot()).connection.state, 'error')
  assert.deepEqual((await snapshot()).stages,added.stages)
  console.log('PASS network failure retains saved progress')
  await app.evaluate(()=>{globalThis.taylorSample='verification'})
  assert.equal((await refresh()).ok,false)
  const held = await snapshot()
  assert.equal(held.connection.state,'verification')
  assert.equal(held.connection.remoteStatus,'Under Review')
  assert.deepEqual(held.stages,added.stages)
  await panel.locator('.submission-website-error').waitFor()
  await app.evaluate(()=>{globalThis.taylorSample='next'})
  assert.equal(ok(await refresh()).changed,false)
  await panel.locator('.submission-website-error').waitFor({state:'hidden'})
  await button(panel,'网站设置').click()
  await button(panel,'取消连接').click()
  await button(page,'连接投稿网站').waitFor()
  const disconnected = await snapshot()
  assert.equal(disconnected.connection,undefined)
  assert.deepEqual(disconnected.stages,added.stages)
  assert.deepEqual(errors,[])
  console.log('PASS verification and disconnect retain history')
} finally { await app.close() }
