import { expandRail, openShortcut } from './desktop-rail-helpers.mjs'
import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const option = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3)
const output = resolve(option('output') || 'test-results/desktop-motion')
mkdirSync(output, { recursive: true })
const executable = option('executable')
const env = { ...process.env, WORKBENCH_DATA_DIR: join(output, `profile-${Date.now()}`), WORKBENCH_DISABLE_CODEX_AUTO:'1', WORKBENCH_DISABLE_GPU_AUTO:'1', WORKBENCH_DISABLE_ARXIV_AUTO:'1', WORKBENCH_DISABLE_METADATA_AUTO:'1', WORKBENCH_DISABLE_NOTIFICATIONS:'1' }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({ executablePath: resolve(executable || 'node_modules/electron/dist/electron.exe'), args: executable ? [] : ['.'], env })
const errors = []
app.on('window', page => page.on('pageerror', error => errors.push(error.message)))
const pageWith = async text => {
  for (let index=0; index<100; index++) {
    const page=app.windows().find(page=>!page.isClosed() && page.url().includes(text))
    if (page) return page
    await new Promise(resolve=>setTimeout(resolve,100))
  }
  throw Error(`Missing window: ${text}`)
}
const unwrap = result => { assert.equal(result.ok,true,result.error?.message); return result.data }
try {
  const rail=await pageWith('rail.html')
  await rail.locator('#workbench').waitFor()
  await rail.mouse.move(1,1)
  const folded=await rail.locator('.rail-dial').boundingBox()
  assert.ok(Math.abs(folded.width-54)<1 && Math.abs(folded.height-108)<1)
  await rail.screenshot({path:join(output,'rail-folded.png')})
  await expandRail(rail)
  assert.ok((await rail.locator('.rail-dial').boundingBox()).width>4*folded.width)
  await rail.screenshot({path:join(output,'rail-expanded.png')})
  await openShortcut(rail, '任务总览')
  const panel=await pageWith('widget.html')
  const settled=async()=>panel.waitForFunction(()=>{
    const route=document.querySelector('.desktop-route'),content=document.querySelector('.desktop-panel-content')
    return route && content && !route.hasAttribute('data-routing') && !route.getAnimations().length &&
      getComputedStyle(route).opacity==='1' && getComputedStyle(route).transform==='none' && getComputedStyle(content).filter==='none'
  })
  await panel.locator('[data-desktop-page=tasks]').waitFor()
  await settled()
  const geometry=await panel.evaluate(()=>{
    const frame=document.querySelector('.desktop-route'),footer=document.querySelector('.desktop-panel-footer')
    const a=frame.getBoundingClientRect(),b=footer.getBoundingClientRect(),scale=a.width/frame.clientWidth
    return {blur:getComputedStyle(footer).backdropFilter,right:(a.right-b.right)/scale,outer:parseFloat(getComputedStyle(frame).borderRadius),inner:parseFloat(getComputedStyle(footer).borderRadius),inset:(b.left-a.left)/scale,bottom:(a.bottom-b.bottom)/scale,width:frame.clientWidth,height:frame.clientHeight}
  })
  assert.ok(geometry.outer>=20 && geometry.outer<50)
  assert.ok(geometry.inset>=14 && Math.abs(geometry.right-geometry.inset)<1)
  assert.equal(geometry.blur,'none')
  assert.ok(geometry.bottom>=-1 && geometry.bottom<=geometry.inset)
  assert.equal(geometry.width,500)
  assert.equal(geometry.height,800)
  console.log('PASS edge shortcuts, rotary selection, panel proportions and aligned footer')

  await rail.evaluate(async()=>{ await Promise.all(['reading','tasks','gpu','checkin','codex'].map(panel=>window.workbench.openDesktopPanel(panel))) })
  await panel.locator('[data-desktop-page=codex]').waitFor()
  await panel.waitForTimeout(500)
  assert.equal(await panel.locator('.desktop-route').evaluate(el=>getComputedStyle(el).opacity),'1')
  for (const kind of ['reading','checkin']) {
    await panel.getByRole('button',{name:'收起面板',exact:true}).click()
    await rail.waitForFunction(()=>document.documentElement.dataset.panelOpen==='false')
    unwrap(await rail.evaluate(kind=>window.workbench.openDesktopPanel(kind),kind))
    await panel.locator(`[data-desktop-page=${kind}]`).waitFor()
    await settled()
    assert.equal(await panel.locator('.desktop-route').evaluate(el=>getComputedStyle(el).opacity),'1')
  }
  await panel.getByRole('button',{name:'面板设置',exact:true}).click()
  await panel.getByRole('dialog',{name:'面板设置'}).waitFor()
  await panel.waitForTimeout(80)
  assert.equal(await panel.locator('.widget-sheet').evaluate(el=>getComputedStyle(el).filter),'none')
  await panel.keyboard.press('Escape')
  await panel.getByRole('dialog').waitFor({state:'hidden'})
  await panel.getByRole('button',{name:'查看本周打卡',exact:true}).click()
  await panel.getByRole('dialog').waitFor()
  await panel.waitForTimeout(450)
  await panel.screenshot({path:join(output,'week-sheet.png')})
  await panel.getByRole('button',{name:'关闭面板',exact:true}).click()
  await panel.getByRole('dialog').waitFor({state:'hidden'})
  await panel.waitForTimeout(380)
  await panel.screenshot({path:join(output,'checkin.png')})
  console.log('PASS rapid route changes, repeated reopen and interrupted sheet return')

  await panel.emulateMedia({reducedMotion:'reduce'})
  await panel.getByRole('button',{name:'面板设置',exact:true}).click()
  const dialog=panel.getByRole('dialog',{name:'面板设置'})
  await dialog.waitFor()
  assert.equal(await dialog.evaluate(el=>el.getAnimations().length),0)
  await panel.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  assert.equal(await panel.locator('.desktop-panel').evaluate(el=>getComputedStyle(el).filter),'none')
  await rail.emulateMedia({reducedMotion:'reduce'})
  await panel.getByRole('button',{name:'收起面板',exact:true}).click()
  await rail.waitForFunction(()=>document.documentElement.dataset.panelOpen==='false')
  await rail.evaluate(()=>document.activeElement?.blur())
  await rail.keyboard.press('Tab')
  await rail.waitForFunction(()=>document.activeElement?.matches('button:focus-visible'))
  assert.equal(await rail.evaluate(()=>getComputedStyle(document.activeElement).transitionDuration),'0s')
  assert.deepEqual(errors,[])
  console.log('PASS reduced motion and keyboard navigation')
} finally { await app.close() }
