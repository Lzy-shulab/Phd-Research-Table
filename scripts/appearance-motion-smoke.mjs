import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync,writeFileSync } from 'node:fs'
import { resolve,join } from 'node:path'

const output=resolve(process.env.PASTEL_OUTPUT||'test-results/appearance-motion',String(Date.now()))
mkdirSync(output,{recursive:true})
const env={...process.env,WORKBENCH_DATA_DIR:join(output,'profile'),WORKBENCH_DISABLE_GPU_AUTO:'1',WORKBENCH_DISABLE_CODEX_AUTO:'1',WORKBENCH_DISABLE_ARXIV_AUTO:'1',WORKBENCH_DISABLE_METADATA_AUTO:'1',WORKBENCH_DISABLE_NOTIFICATIONS:'1',WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1'}
delete env.ELECTRON_RUN_AS_NODE
const executablePath=resolve(process.env.WORKBENCH_TEST_EXECUTABLE||'node_modules/electron/dist/electron.exe')
const packaged=Boolean(process.env.WORKBENCH_TEST_EXECUTABLE)
let app
const checks=[]
const start=async()=>{app=await electron.launch({executablePath,args:packaged?['--workbench']:['.','--workbench'],env});await app.firstWindow();const page=app.windows().find(p=>p.url().includes('index.html'));await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor();return page}
const unwrap=r=>{assert.equal(r.ok,true,r.error?.message);return r.data}
try{
  let page=await start()
  const nav=name=>page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name,exact:true})
  unwrap(await page.evaluate(()=>window.workbench.updateInterfacePreferences({background:'sage',fontSize:16,dockAutoHide:false})))
  await nav('设置').click();await page.getByRole('button',{name:'日光白背景',exact:true}).waitFor()
  assert.equal(await page.getByRole('group',{name:'软件背景',exact:true}).getByRole('button').count(),3)
  await page.getByRole('button',{name:'极夜黑背景',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark'&&document.documentElement.dataset.background==='midnight')
  await page.getByRole('button',{name:'日光白背景',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light'&&document.documentElement.dataset.background==='default')
  assert.equal(unwrap(await page.evaluate(()=>window.workbench.interfacePreferences())).preferences.background,'sage')
  await page.locator('.follow-system-button').click()
  for(const scheme of ['dark','light']){await page.emulateMedia({colorScheme:scheme});await page.waitForFunction(s=>document.documentElement.dataset.theme===s,scheme)}
  checks.push('Two visible backgrounds follow light/dark/system without rewriting legacy background records')
  await nav('文献阅读').click()
  await page.waitForFunction(()=>{const stage=document.querySelector('.workspace-stage:not([inert])');return stage && Number(getComputedStyle(stage).opacity)>0 && Number(getComputedStyle(stage).opacity)<1},null,{timeout:3000})
  for(const label of ['科研成果','论文投稿','小研 AI','研究计划'])await nav(label).click()
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor();await page.waitForTimeout(500)
  assert.equal(await page.locator('.workspace-stage:not([inert])').count(),1)
  assert.equal(await page.locator('.workspace-stage:not([inert])').evaluate(e=>getComputedStyle(e).filter),'none')
  checks.push('Workspace transition has intermediate frames and rapid navigation reaches the final page with crisp resting content')
  await page.emulateMedia({reducedMotion:'reduce'});await nav('科研成果').click();await page.getByRole('button',{name:'添加成果',exact:true}).waitFor()
  assert.equal(await page.locator('.workspace-stage:not([inert])').evaluate(e=>getComputedStyle(e).animationName),'none')
  await page.getByRole('button',{name:'添加成果',exact:true}).click();await page.getByRole('dialog').waitFor()
  assert.ok(await page.getByRole('dialog').evaluate(e=>parseFloat(getComputedStyle(e).animationDuration) <= .001))
  await page.keyboard.press('Escape');await nav('设置').click();await page.getByRole('button',{name:'极夜黑背景',exact:true}).click()
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
  checks.push('Reduced motion disables workspace and dialog blur while controls remain usable')
  await app.close();page=await start();await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark'&&document.documentElement.dataset.background==='midnight')
  assert.equal(unwrap(await page.evaluate(()=>window.workbench.interfacePreferences())).preferences.fontSize,16)
  checks.push('Appearance and other interface preferences survive reopening')
  writeFileSync(join(output,'result.json'),JSON.stringify({checks},null,2));console.log(JSON.stringify({checks},null,2))
}finally{await app?.close()}
