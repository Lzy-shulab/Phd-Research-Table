import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const output=resolve('test-results/library-viewport',String(Date.now()))
const fixtures=join(output,'fixtures')
mkdirSync(fixtures,{recursive:true})
const source=readFileSync('tests/fixtures/translation-check.pdf')
const files=Array.from({length:55},(_,index)=>{
  const path=join(fixtures,'研究方法对照试验 '+String(index+1).padStart(2,'0')+'.pdf')
  writeFileSync(path,Buffer.concat([source, Buffer.from('\n% Sample '+index+'\n')]))
  return path
})
const env={...process.env, WORKBENCH_DATA_DIR:join(output,'profile'),WORKBENCH_DISABLE_WIDGET_AUTO:'1',
  WORKBENCH_DISABLE_ARXIV_AUTO:'1',WORKBENCH_DISABLE_GPU_AUTO:'1',WORKBENCH_DISABLE_CODEX_AUTO:'1',
  WORKBENCH_DISABLE_NOTIFICATIONS:'1',WORKBENCH_DISABLE_METADATA_AUTO:'1',WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1'}
delete env.ELECTRON_RUN_AS_NODE
const executablePath=process.env.WORKBENCH_TEST_EXECUTABLE
const app=await electron.launch(executablePath?{executablePath,args:[],env}:{args:['.'],env})
app.context().setDefaultTimeout(15000)
const page=await app.firstWindow()
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const grid=page.locator('.paper-grid')
const scroll=page.locator('.library-scroll')
const coverCount=()=>page.locator('.paper-grid .pdf-cover img').count()
const workers=()=>page.workers().filter(worker=>/pdf\.worker/i.test(worker.url())).length
const waitForImage=async index=>{
  await page.waitForFunction(i=>{
    const cover=Array.from(document.querySelectorAll('.paper-grid .pdf-cover')).at(i)
    return cover?.querySelector('img')?.naturalWidth>0
  },index)
}
const capture=async name=>page.screenshot({path:join(output,name+'.png'),animations:'disabled',scale:'css'})
try {
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setContentSize(1440,900);w.showInactive()})
  const imported=await page.evaluate(async files=>{
    const ok=r=>{if(!r.ok)throw Error(r.error.message);return r.data}
    const folder=ok(await window.workbench.createFolder({name:'对照研究',parentId:null}))
    const subgroup=ok(await window.workbench.createFolder({name:'系统比较',parentId:folder.id}))
    const imported=ok(await window.workbench.importPapers(files.slice(0,45),subgroup.id,false))
    return imported.added+ok(await window.workbench.importPapers(files.slice(45),null,false)).added
  },files)
  assert.equal(imported,55)
  await page.reload()
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  assert.equal(workers(),0)
  const started=performance.now()
  await page.locator('.dock-item[data-section=literature]').click()
  await page.getByRole('group', { name: '文献显示方式' }).getByRole('button', { name: '平铺', exact: true }).click()
  await page.waitForFunction(()=>document.querySelectorAll('.paper-card').length===55)
  const ready=performance.now()-started
  await waitForImage(0)
  const first=performance.now()-started
  await delay(900)
  const initial=await coverCount()
  assert.ok(initial>0 && initial<imported, 'Covers should be limited to the viewport and its margin')
  await capture('library')
  const sampled=[]
  for(const fraction of [.45,.85,.13,1]){
    await scroll.evaluate((element,f)=>{element.scrollTop=element.scrollHeight*f},fraction)
    await delay(70)
    sampled.push(await coverCount())
  }
  await waitForImage(-1)
  const peakWorkers=workers()
  assert.equal(peakWorkers,1)
  await grid.locator('.paper-cover-button').last().click()
  await page.locator('.intro-read').click()
  await page.locator('.pdf-page[data-rendered=true] .textLayer span').first().waitFor()
  assert.equal(workers(),1)
  await page.getByRole('button',{name:/返回文献介绍/}).click()
  await page.locator('.reader-dialog').waitFor({state:'detached'})
  await page.locator('.intro-close').click()
  await page.locator('.literature-intro').waitFor({state:'detached'})
  await scroll.evaluate(element=>{element.scrollTop=0})
  await waitForImage(0)
  await page.locator('.folder-name[title="对照研究"]').click()
  await page.waitForFunction(()=>document.querySelectorAll('.paper-card').length===45)
  assert.equal(await page.locator('.folder-name[title="对照研究"] small').textContent(),'45')
  const input=page.getByLabel('搜索文献',{exact:true})
  await input.fill('对照试验 04')
  await page.waitForFunction(()=>document.querySelectorAll('.paper-card').length===1)
  await input.fill('')
  await page.waitForFunction(()=>document.querySelectorAll('.paper-card').length===45)
  await page.getByRole('group',{name:'文献显示方式'}).getByRole('button',{name:'列表'}).click()
  await page.locator('.paper-compact-list').waitFor()
  assert.equal(await page.locator('.paper-compact-row').count(),45)
  await capture('list')
  await page.locator('.dock-item[data-section=planner]').click()
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS 55 PDF fixtures, scrolling, shared reader, two folder levels, search and list',
    JSON.stringify({ready:Math.round(ready),first:Math.round(first),initial,sampled,peakWorkers,output}))
} catch(error){
  console.error(output,errors)
  await capture('failed').catch(()=>{})
  throw error
} finally {await app.close()}
