import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const dir = resolve('test-results/dock-pages',String(Date.now()))
mkdirSync(dir,{recursive:true})
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const env = { ...process.env, WORKBENCH_DATA_DIR: join(dir,'profile'), WORKBENCH_DISABLE_WIDGET_AUTO:'1',
  WORKBENCH_DISABLE_GPU_AUTO:'1', WORKBENCH_DISABLE_NOTIFICATIONS:'1', WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1',
  WORKBENCH_DISABLE_ARXIV_AUTO:'1', WORKBENCH_DISABLE_METADATA_AUTO:'1', WORKBENCH_DISABLE_CODEX_AUTO:'1' }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch(exe ? {executablePath:exe,args:[],env} : {args:['.'],env})
app.context().setDefaultTimeout(9000)
const page = await app.firstWindow()
const errors = []
page.on('pageerror',error=>errors.push(error.message))
const button = (label,context=page) => context.getByRole('button',{name:label,exact:true})
const navigation = page.getByRole('navigation',{name:'科研工作空间'})
const section = label => button(label,navigation).click()
const choose = name => page.getByRole('switch',{name:'在底栏显示'+name,exact:true}).click()
const settled = async count => {
  await page.waitForFunction(n=>document.querySelectorAll('.dock-item').length===n && !document.body.innerText.includes('正在保存外观'),count)
  await page.waitForTimeout(350)
  if (!count) return
  const layout = await navigation.evaluate(node => {
    const buttons=[...node.querySelectorAll('button')].map(el=>el.getBoundingClientRect())
    const rect=node.getBoundingClientRect()
    const equal=buttons.every(b=>Math.abs(b.width-buttons[0].width)<1)
    const even=buttons.slice(1).every((b,i)=>Math.abs(b.left-buttons[i].right-3)<1)
    return {equal, even, centered:Math.abs(rect.right-buttons.at(-1).right-buttons[0].left+rect.left)<1,
      visible: buttons.every(b=>b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight+1),
      active:node.querySelector('button[aria-current]')?.textContent,
      marker: getComputedStyle(node.querySelector('.dock-selection')).opacity}
  })
  assert.ok(layout.equal&&layout.even&&layout.centered&&layout.visible,JSON.stringify(layout))
  assert.equal(layout.marker,layout.active ? '1' : '0')
}
const screenshot = async tag => {
  await page.mouse.move(300,20)
  await page.waitForTimeout(450)
  await page.screenshot({path:join(dir,tag+'.png'),scale:'css'})
}
const resize = (width,height) => app.evaluate(({ BrowserWindow },size)=>BrowserWindow.getAllWindows()[0].setContentSize(...size),[width,height])
const show = async name => {
  await button('所有页面').click()
  await button(name,page.getByRole('dialog')).click()
  await page.getByRole('dialog').waitFor({state:'hidden'})
}
try {
  console.log(dir)
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  await resize(1600,1000)
  await settled(7)
  await section('设置')
  await button('底部导航栏').click()
  await page.locator('#dock-settings').waitFor()
  await page.waitForTimeout(720)
  await choose('研究报表')
  await settled(6)
  assert.equal(await button('研究报表',navigation).count(),0)
  await screenshot('six')
  await choose('小研 AI')
  await choose('设置')
  await settled(4)
  await screenshot('four')
  await page.waitForFunction(async()=> (await window.workbench.interfacePreferences()).data.preferences.hiddenDockSections.length===3)
  await page.reload()
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  await settled(4)
  await button('所有页面').click()
  await screenshot('menu')
  await button('研究报表',page.getByRole('dialog')).click()
  await page.locator('.report-goals').waitFor()
  await settled(4)
  await section('论文投稿')
  await page.locator('.submissions-workspace').waitFor()
  await settled(4)
  console.log('PASS dock hides individual pages, centers surviving buttons and preserves direct access after reload')
  await show('自定义底部导航栏')
  await page.locator('#dock-settings').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  for(const label of ['文献阅读','科研成果','论文投稿','研究计划']) await choose(label)
  await settled(0)
  assert.equal(await navigation.count(),0)
  await show('研究计划')
  await show('自定义底部导航栏')
  await button('全部显示').click()
  await settled(7)
  assert.equal(await button('所有页面').count(),0)
  await button('外观与显示').click()
  await button('特大字号 18').click()
  await resize(1100,700)
  await button('深色模式').click()
  await button('底部导航栏').click()
  await choose('研究报表')
  await settled(6)
  await screenshot('compact')
  assert.ok(await page.locator('.dock-options button').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)))
  await page.locator('.display-toggle-grid button').filter({hasText:'自动隐藏 Dock'}).click()
  await page.locator('.dock-auto-hide').waitFor()
  await button('底部导航栏').click()
  await choose('论文投稿')
  await page.mouse.move(720,699)
  await settled(5)
  await section('科研成果')
  await page.locator('.outputs-workspace').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS all-hidden recovery, reset, 18px dark compact mode and auto-hiding dock')
} catch(error) {
  await screenshot('review')
  throw error
} finally { await app.close() }
