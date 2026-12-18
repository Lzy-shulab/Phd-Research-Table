import { expandRail, openShortcut } from './desktop-rail-helpers.mjs'
import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'

const option = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3)
const executable = option('executable')
const output = resolve(option('output') || 'test-results/rail-hover/interaction')
mkdirSync(output, { recursive: true })
const env = { ...process.env, WORKBENCH_DATA_DIR: join(output, `profile-${Date.now()}`),
  WORKBENCH_DISABLE_CODEX_AUTO: '1', WORKBENCH_DISABLE_GPU_AUTO: '1', WORKBENCH_DISABLE_ARXIV_AUTO: '1',
  WORKBENCH_DISABLE_METADATA_AUTO: '1', WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO: '1', WORKBENCH_DISABLE_NOTIFICATIONS: '1' }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({ executablePath: resolve(executable || 'node_modules/electron/dist/electron.exe'), args: executable ? [] : ['.'], env })
app.context().setDefaultTimeout(10000)
const errors = [], checks = []
app.on('window', page => page.on('pageerror', error => errors.push(error.message)))
const pass = message => { checks.push(message); console.log('PASS', message) }
try {
  const rail = await app.firstWindow()
  rail.on('pageerror', error => errors.push(error.message))
  await rail.locator('#workbench').waitFor()
  await rail.mouse.move(1, 1)
  const shortcut = id => rail.locator('[data-panel="'+id+'"]')
  const active = rail.locator('.dial-option[aria-current="true"]')
  const dial = rail.locator('.rail-dial:not([inert])')
  const snapshot = async name => {
    await rail.waitForTimeout(425)
    await rail.screenshot({path:join(output,name+'.png'),scale:'css',omitBackground:true})
  }
  const selected = async id => {
    await dial.waitFor()
    await rail.waitForFunction(id => document.querySelector('.dial-option[aria-current=true]')?.dataset.panel===id,id)
    await rail.waitForFunction(() => {
      const dial=document.querySelector('.rail-dial')
      const option=document.querySelector('.dial-option[aria-current=true]')
      const r=option?.getBoundingClientRect(),box=dial?.getBoundingClientRect()
      return r && box && Math.abs(box.top+box.height/2-r.top-r.height/2)<.5
    })
    assert.equal(await active.count(),1)
  }
  const update = async patch => {
    const result=await rail.evaluate(p=>window.workbench.updateWidgetPreferences(p),patch)
    assert.ok(result.ok,result.error?.message)
  }
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('rail.html'))
    const original = window.setIgnoreMouseEvents.bind(window)
    globalThis.railPointerStates = []
    window.setIgnoreMouseEvents = (ignore, options) => { globalThis.railPointerStates.push(ignore); original(ignore, options) }
  })
  await snapshot('compact')
  const closed = await rail.locator('.rail-dial').boundingBox()
  const launcher = await rail.locator('#workbench').boundingBox()
  assert.ok(Math.abs(closed.width-54)<1 && Math.abs(closed.height-108)<1)
  assert.equal(await rail.locator('#rail-shortcuts .rail-note:visible').count(),0)
  assert.equal(await dial.count(),0)
  assert.equal(app.windows().length,1)
  await rail.locator('#workbench').hover()
  await rail.waitForFunction(()=>document.documentElement.dataset.dialOpen==='true')
  const radii = await rail.locator('.rail-dial').evaluate(async node=>{
    const widths = []
    while(node.getAnimations().length && widths.length<100) {
      widths.push(node.getBoundingClientRect().width)
      await new Promise(requestAnimationFrame)
    }
    return widths
  })
  if (!await rail.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    assert.ok(radii.some(w=>w>60&&w<325), 'Semicircle expands from the edge')
  }
  await expandRail(rail)
  const expanded = await rail.locator('.rail-dial').boundingBox()
  const openLauncher = await rail.locator('#workbench').boundingBox()
  assert.ok(Math.abs(launcher.y + launcher.height / 2 - openLauncher.y - openLauncher.height / 2) < 1)
  assert.equal(await rail.locator('.dial-counter').innerText().then(value => value.replace(/\s/g,'')), '1/6')
  assert.ok(expanded.width>closed.width*4 && Math.abs(expanded.height - expanded.width*2)<1)
  assert.equal(await rail.locator('#rail-shortcuts .rail-note:visible').count(),6)
  await selected('checkin')
  await app.evaluate(({ BrowserWindow }) => {
    const rail = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('rail.html'))
    rail.webContents.send('codex:usage-changed', {
      updatedAt: Date.now(), error: null,
      windows: [{ durationMinutes: 300, label: '5 小时', remainingPercent: 100 }, { durationMinutes: 10080, label: '本周', remainingPercent: 100 }]
    })
  })
  await rail.getByText('5h 100% / 周 100%', { exact: true }).waitFor()
  assert.ok(await rail.locator('.dial-option').evaluateAll(buttons => buttons.every(button => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(button).transform)
    const detail = button.querySelector('.rail-detail')
    return matrix.a === 1 && matrix.b === 0 && detail.scrollWidth <= detail.clientWidth
  })), 'Every label stays upright and both quota percentages fit')
  const selection = await rail.locator('.dial-lens').boundingBox()
  await rail.keyboard.press('ArrowDown')
  await selected('tasks')
  assert.deepEqual(await rail.locator('.dial-lens').boundingBox(), selection)
  await rail.keyboard.press('ArrowUp')
  await selected('checkin')
  pass('fixed selection, horizontal labels and full two-window quota')
  await rail.mouse.wheel(0,110)
  await selected('tasks')
  await snapshot('dial-light')
  await rail.mouse.wheel(0,110)
  await selected('submissions')
  await rail.mouse.wheel(0,-110)
  await selected('tasks')
  await rail.mouse.move(1,1)
  await dial.waitFor({state:'hidden'})
  await rail.waitForFunction(()=>document.querySelector('.rail-dial').getBoundingClientRect().width<55)
  await expandRail(rail)
  await selected('tasks')
  pass('leaving the wheel restores the compact half-disc; hover reopens at the previous choice')
  await update({theme:'midnight'})
  await rail.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
  await snapshot('dial-dark')
  pass('six direct shortcuts settle on the selection line in both themes')
  const box=await active.boundingBox()
  const x=box.x+box.width/2,y=box.y+box.height/2
  await rail.mouse.move(x,y,{steps:11})
  await rail.mouse.down()
  await rail.mouse.move(x+9,y-81,{steps:12})
  await rail.waitForTimeout(120)
  await rail.mouse.up()
  await selected('submissions')
  assert.equal(app.windows().length,1)
  const ready=app.waitForEvent('window')
  await rail.getByRole('button',{name:'打开所选便签，论文投稿'}).locator('.dial-counter').click()
  const panel=await ready
  const title=panel.locator('.desktop-header strong')
  await title.filter({hasText:'论文投稿'}).waitFor()
  await dial.waitFor({state:'hidden'})
  await openShortcut(rail,'任务总览')
  await title.filter({hasText:'任务总览'}).waitFor()
  assert.equal(await rail.locator('.dial-engraving [data-pointed]').getAttribute('data-shortcut'), 'tasks')
  assert.equal(app.windows().length,2)
  await panel.getByRole('button',{name:'收起面板',exact:true}).click()
  await rail.waitForFunction(()=>document.documentElement.dataset.panelOpen==='false')
  pass('rotary drag does not open a panel until committed; the original shortcuts still switch')
  await rail.mouse.move(1,1)
  await dial.waitFor({state:'hidden'})
  await rail.waitForTimeout(280)
  const pointerStates=await app.evaluate(()=>globalThis.railPointerStates)
  assert.ok(pointerStates.includes(false) && pointerStates.at(-1)===true)
  await expandRail(rail)
  await shortcut('reading').dispatchEvent('dragover')
  await rail.locator('.rail-note.is-dragging .rail-copy').waitFor()
  await shortcut('reading').dispatchEvent('dragleave')
  await rail.locator('.rail-note.is-dragging').waitFor({state:'detached'})
  pass('transparent area passes through and PDF drop feedback stays available')
  await rail.emulateMedia({reducedMotion:'reduce'})
  await shortcut('gpu').focus()
  await rail.keyboard.press('ArrowDown')
  await selected('codex')
  await rail.keyboard.press('ArrowDown')
  await selected('checkin')
  assert.ok(await dial.evaluate(e=>getComputedStyle(e).transitionDuration==='0s'))
  await rail.keyboard.press('End')
  await selected('codex')
  await rail.keyboard.press('ArrowUp')
  await selected('gpu')
  await rail.keyboard.press('Enter')
  await title.filter({hasText:'GPU 监控'}).waitFor()
  await panel.getByRole('button',{name:'收起面板',exact:true}).click()
  await rail.waitForFunction(()=>document.documentElement.dataset.panelOpen==='false')
  pass('keyboard navigation wraps, opens the selected tool and respects reduced motion')
  await update({railOrder:['reading','tasks','gpu','submissions','checkin','codex'],hiddenPanels:['tasks','submissions','codex']})
  await expandRail(rail)
  await shortcut('reading').focus()
  await selected('reading')
  await rail.mouse.wheel(0,105)
  await selected('gpu')
  await snapshot('three')
  assert.equal(await dial.evaluate(node=>node.offsetWidth),300)
  assert.equal(await rail.evaluate(() => document.activeElement === document.querySelector('.rail-dial') &&
    document.activeElement.getAttribute('aria-activedescendant') === document.querySelector('.dial-option[data-pointed]')?.id), true)
  await rail.keyboard.press('Enter')
  await title.filter({hasText:'GPU 监控'}).waitFor()
  await panel.getByRole('button',{name:'收起面板',exact:true}).click()
  await rail.waitForFunction(()=>document.documentElement.dataset.panelOpen==='false')
  await expandRail(rail)
  await selected('gpu')
  pass('wheel after keyboard focus keeps Enter on the selected shortcut')
  await rail.keyboard.press('Escape')
  await dial.waitFor({state:'hidden'})
  await update({hiddenPanels:['tasks','submissions','codex','checkin']})
  await expandRail(rail)
  await rail.keyboard.press('End')
  await rail.keyboard.press('ArrowDown')
  await selected('gpu')
  await rail.keyboard.press('Home')
  await rail.keyboard.press('ArrowUp')
  await selected('reading')
  await update({hiddenPanels:['tasks','submissions','codex','checkin','gpu']})
  await rail.keyboard.press('ArrowDown')
  await selected('reading')
  assert.equal(await rail.locator('.dial-option:visible').count(),1)
  pass('compact dial respects both stops and a single remaining entry')
  await update({hiddenPanels:['tasks','submissions','codex','gpu','checkin','reading']})
  assert.equal(await rail.locator('#rail-shortcuts .rail-note:visible').count(),0)
  assert.ok(await rail.locator('#workbench').isVisible())
  pass('hide and reorder update angular selection; workbench remains reachable')
  assert.deepEqual(errors,[])
  writeFileSync(join(output,'result.json'),JSON.stringify({checks,errors},null,2))
} catch(error) {
  const rail=app.windows().find(w=>w.url().includes('rail.html'))
  if(rail) await rail.screenshot({path:join(output,'review.png'),scale:'css'})
  console.log(errors)
  throw error
} finally { await app.close() }
