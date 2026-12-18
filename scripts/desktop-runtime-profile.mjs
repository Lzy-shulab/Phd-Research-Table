import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { _electron as electron } from 'playwright'

// Compare the same window sizes and fixture workload in two packaged desktop builds.
// Timings are observations, not machine-independent thresholds.
const output = resolve('test-results/desktop-runtime', String(Date.now()))
mkdirSync(output, { recursive: true })
const executablePath = process.env.WORKBENCH_TEST_EXECUTABLE
const env = {
  ...process.env,
  WORKBENCH_DATA_DIR: join(output, 'profile'),
  WORKBENCH_DISABLE_GPU_AUTO: '1',
  WORKBENCH_DISABLE_CODEX_AUTO: '1',
  WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1',
  WORKBENCH_DISABLE_NOTIFICATIONS: '1',
  WORKBENCH_DISABLE_LEGACY_TRANSLATION_ENGINE: '1'
}
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch(executablePath ? { executablePath: resolve(executablePath), args: [], env } : { args: ['.'], env })
app.context().setDefaultTimeout(15000)
const result = { version: await app.evaluate(({ app }) => app.getVersion()), memory: {}, motion: {}, errors: [] }
const pageFor = async name => {
  for (let index = 0; index < 150; index++) {
    const page = app.windows().find(page => page.url().includes(name + '.html'))
    if (page) {
      page.on('pageerror', error => result.errors.push(error.message))
      return page
    }
    await delay(80)
  }
  throw Error('Missing desktop window ' + name)
}
const percentile = (values, p) => [...values].sort((a,b) => a-b)[Math.ceil(values.length * p)-1]
const round = n => Math.round(n * 10) / 10
const sample = async label => {
  // Do not force collection or trim working sets. Allow outstanding paints to finish.
  await delay(1600)
  await app.evaluate(({ app }) => { app.getAppMetrics() })
  const series = []
  for (let i = 0; i < 4; i++) {
    await delay(1100)
    series.push(await app.evaluate(({ app, BrowserWindow }) => {
      const windows = new Map(BrowserWindow.getAllWindows().map(w => [w.webContents.getOSProcessId(), w.webContents.getURL().split('/').at(-1).split('?')[0]]))
      const sizes = {}
      let total = 0, working = 0, cpu = 0
      for (const item of app.getAppMetrics()) {
        const kind = windows.get(item.pid) || item.type
        const bytes = (item.memory.privateBytes ?? 0) / 1024
        sizes[kind] = (sizes[kind] || 0) + bytes
        total += bytes
        working += item.memory.workingSetSize / 1024
        cpu += item.cpu.percentCPUUsage
      }
      return { total, working, cpu, sizes }
    }))
  }
  const values = {
    privateMiB: round(percentile(series.map(x => x.total), .5)),
    workingSetMiB: round(percentile(series.map(x => x.working), .5)),
    meanCPU: Math.round(series.reduce((s,x) => s + x.cpu, 0) / series.length * 100) / 100,
    processes: Object.fromEntries(Object.keys(series.at(-1).sizes).map(key =>
      [key, round(percentile(series.map(x => x.sizes[key] || 0),.5))]))
  }
  result.memory[label] = values
  console.log(label, JSON.stringify(values))
}
const switches = async (page, labels, surface) => {
  const measurements = []
  for (const label of labels) {
    const stats = await page.evaluate(async ({ label, surface }) => {
      const widget = surface === 'panels'
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      const times = []
      let prior = await frame()
      const start = performance.now()
      if (widget) {
        const request = await window.workbench.openDesktopPanel(label)
        if (!request.ok) throw Error(request.error.message)
      } else {
        const button = document.querySelector('.dock-item[data-section="' + label + '"]')
        if (!button) throw Error('Missing workspace ' + label)
        button.click()
      }
      let appeared = 0, settledFrames = 0
      while (performance.now() - start < 6000) {
        const now = await frame()
        times.push(now - prior)
        prior = now
        const root = widget
          ? document.querySelector('[data-desktop-page="' + label + '"] .desktop-panel:not(.desktop-loading)')
          : document.querySelector('.workspace-stage:not([inert])')
        if (!root || !widget && (document.documentElement.dataset.workspaceSection !== label || !root.querySelector('main'))) continue
        if (!appeared) appeared = performance.now() - start
        const style = getComputedStyle(root)
        const resting = !root.closest('[data-routing]') && Number(style.opacity) > .998 && style.transform === 'none' && style.filter === 'none'
        settledFrames = resting ? settledFrames + 1 : 0
        if (settledFrames >= 2) return { appeared, elapsed: performance.now() - start, times }
      }
      throw Error('Did not settle on ' + label)
    }, { label, surface })
    measurements.push({ label, ...stats })
    await delay(110)
  }
  const intervals = measurements.flatMap(m => m.times)
  result.motion[surface] = {
    count: measurements.length,
    medianArrivalMs: round(percentile(measurements.map(m => m.appeared),.5)),
    medianSettledMs: round(percentile(measurements.map(m => m.elapsed),.5)),
    p95FrameMs: round(percentile(intervals,.95)),
    over32ms: intervals.filter(t => t > 32).length,
    over50ms: intervals.filter(t => t > 50).length,
    longestFrames: measurements.map(m => [m.label,round(Math.max(...m.times))]).filter(([,ms])=>ms>32),
    frames: intervals.length,
    transitions: measurements.map(({ label, appeared, elapsed }) => [label, round(appeared), round(elapsed)])
  }
  console.log(surface, JSON.stringify(result.motion[surface]))
}
try {
  console.log(result.version, output)
  const rail = await pageFor('rail')
  await rail.locator('#workbench').waitFor()
  await sample('rail')
  await rail.evaluate(() => window.workbench.openDesktopPanel('checkin'))
  const panel = await pageFor('widget')
  await panel.getByRole('progressbar', { name: '本周研究进度' }).waitFor()
  await sample('checkin')
  await switches(panel, ['tasks','reading','submissions','codex','checkin','tasks','reading','submissions','codex','checkin'], 'panels')
  await sample('afterPanels')
  await rail.evaluate(() => window.workbench.openWorkbench())
  const main = await pageFor('index')
  await main.getByRole('heading', { name:'今日计划', exact:true }).waitFor()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html')).setContentSize(1440,900))
  result.viewport = await main.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])
  result.workersAtLaunch = main.workers().length
  await sample('workbench')
  await main.evaluate(async () => {
    const unwrap = r => { if (!r.ok) throw Error(r.error.message); return r.data }
    const date = new Date().toLocaleDateString('en-CA')
    for (const [name, colorKey] of [['图像重建','blue'],['材料识别','sage'],['课题汇报','amber']]) {
      const project = unwrap(await window.workbench.createProject({ name, colorKey, description: '隔离界面测量' }))
      for (let i = 1; i <= 16; i++) unwrap(await window.workbench.createTask({ projectId: project.id, title: name + ' · 整理第 ' + i + ' 组实验记录', scheduledDate: date }))
    }
  })
  await main.reload()
  await main.getByTestId('task-row').nth(47).waitFor()
  await delay(1000)
  const detailed = process.env.WORKBENCH_TRACE_FRAMES === '1'
  if (detailed) await main.evaluate(() => {
    window.longFrames=[]
    if(!PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) return
    const observer=new PerformanceObserver(list=>{
      for(const frame of list.getEntries()) window.longFrames.push({
        workspace:document.documentElement.dataset.workspaceSection,ms:Math.round(frame.duration),
        rendering:frame.renderStart ? Math.round(frame.startTime+frame.duration-frame.renderStart) : null,
        scripts:frame.scripts.map(entry=>({name:entry.sourceFunctionName,style:Math.round(entry.forcedStyleAndLayoutDuration),
          ms:Math.round(entry.duration),task:entry.invoker})).sort((a,b)=>b.ms-a.ms).slice(0,3)
      })
    })
    observer.observe({type:'long-animation-frame'})
  })
  await switches(main, ['literature','outputs','submissions','reports','settings','planner','literature','outputs','submissions','reports','settings','planner'], 'workspaces')
  await sample('afterWorkspaces')
  if(detailed) {
    result.frames=await main.evaluate(()=>window.longFrames)
    console.log('Long frames',JSON.stringify(result.frames))
  }
  await main.evaluate(() => window.workbench.returnToDesktop()).catch(() => {})
  await sample('returnedToPanel')
  await panel.evaluate(() => window.workbench.hideWidget())
  await sample('folded')
  assert.deepEqual(result.errors, [])
} finally {
  writeFileSync(join(output, 'results.json'), JSON.stringify(result, null, 2))
  await app.close()
}
