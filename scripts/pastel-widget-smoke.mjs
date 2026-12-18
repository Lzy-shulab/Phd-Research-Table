import { openShortcut } from './desktop-rail-helpers.mjs'
import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { captureContrast } from './ui-contrast-capture.mjs'

const output=resolve(process.env.PASTEL_OUTPUT || 'test-results/widget-ui-'+Date.now())
mkdirSync(output,{recursive:true})
const env={...process.env,WORKBENCH_DATA_DIR:join(output,'profile'),WORKBENCH_DISABLE_GPU_AUTO:'1',WORKBENCH_DISABLE_CODEX_AUTO:'1',WORKBENCH_DISABLE_ARXIV_AUTO:'1',WORKBENCH_DISABLE_METADATA_AUTO:'1',WORKBENCH_DISABLE_NOTIFICATIONS:'1',WORKBENCH_DISABLE_LEGACY_TRANSLATION_ENGINE:'1'}
delete env.ELECTRON_RUN_AS_NODE
const exe=process.env.WORKBENCH_TEST_EXECUTABLE
const app=await electron.launch({executablePath:resolve(exe || 'node_modules/electron/dist/electron.exe'),args:exe?[]:['.'],env})
const errors=[],materials=[]
app.context().setDefaultTimeout(15000)
app.on('window',p=>p.on('pageerror',e=>errors.push(e.message)))
const unwrap=r=>{assert.equal(r.ok,true,r.error?.message);return r.data}
const pageWith=async needle=>{for(let i=0;i<100;i++){const p=app.windows().find(p=>p.url().includes(needle));if(p)return p;await new Promise(r=>setTimeout(r,100))}throw Error('Missing '+needle)}
try{
  const rail=await pageWith('rail.html')
  await app.evaluate(({ipcMain})=>{
    const stamp=new Date().toISOString()
    ipcMain.removeHandler('gpu:snapshot');ipcMain.handle('gpu:snapshot',()=>({ok:true,data:{auth:'ready',error:null,updatedAt:stamp,total:2,idle:1,busy:1,unknown:0,teamMembers:['Researcher'],alerts:{enabled:false,available:true,error:null},servers:[{id:'fixture',name:'研究服务器',collectedAt:stamp,fresh:true,warning:'',devices:[{id:'idle',key:'0',index:0,name:'NVIDIA RTX 4090',state:'idle',utilization:0,memoryUsedMb:0,memoryTotalMb:24576,owners:[],workloads:0},{id:'busy',key:'1',index:1,name:'NVIDIA RTX 4090',state:'busy',utilization:72,memoryUsedMb:16384,memoryTotalMb:24576,owners:['Researcher'],workloads:1}]}],cpolar:{tunnels:[],checkedAt:stamp,updatedAt:stamp,error:null}}}))
    ipcMain.removeHandler('codex:usage');ipcMain.handle('codex:usage',()=>({ok:true,data:{windows:[{label:'5 小时',durationMinutes:300,remainingPercent:72,resetsAt:Date.now()+3600000},{label:'本周',durationMinutes:10080,remainingPercent:48,resetsAt:Date.now()+86400000}],availableResetCredits:2,resetExpirations:[],updatedAt:Date.now(),error:null}}))
  })
  await openShortcut(rail, '打卡记录')
  const panel=await pageWith('widget.html')
  await rail.getByRole('button',{name:'打开 PhD 工作台',exact:true}).click()
  const main=await pageWith('index.html')
  await main.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  const api=async(fn,arg)=>unwrap(await main.evaluate(fn,arg))
  const project=await api(p=>window.workbench.createProject(p),{name:'多模态研究',description:'隔离视觉示例',colorKey:'sage'})
  for(const [title,priority] of [['补充跨域实验','high'],['整理研究笔记','low']])await api(p=>window.workbench.createTask(p),{title,priority,projectId:project.id,scheduledDate:new Date().toLocaleDateString('en-CA')})
  await api(p=>window.workbench.importPapers([p],null,false),resolve('tests/fixtures/translation-check.pdf'))
  await api(p=>window.workbench.createSubmission(p),{title:'跨域表面缺陷识别的多模态表示学习',journal:'IEEE TII',manuscriptId:'TII-2026-1042',stages:[{name:'大修',occurredOn:'2026-11-01'}],revisionDueDate:'2026-11-30',reminderEnabled:false,reminderDays:3,notes:'补充实验与回复意见。'})
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')).hide())
  const capture=async(name,selector)=>{
    await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('widget.html'));w.webContents.setBackgroundThrottling(false);w.showInactive()})
    await panel.waitForTimeout(750)
    const value=await panel.locator(selector).evaluateAll(elements=>elements.map(element=>{
      let surface=element
      while(surface.parentElement && getComputedStyle(surface).backgroundColor==='rgba(0, 0, 0, 0)') surface=surface.parentElement
      const style=getComputedStyle(surface),rect=element.getBoundingClientRect()
      return {class:element.className,background:style.backgroundColor,width:rect.width,blur:style.backdropFilter,
        right:rect.right,overflow:element.scrollWidth-element.clientWidth}
    }))
    assert.ok(value.length>0,name+' visible content')
    assert.ok(value.every(v=>v.width>0 && v.overflow<=1 && v.background!=='rgba(0, 0, 0, 0)' && v.blur==='none'),name+' clean surfaces without extra blur '+JSON.stringify(value))
    assert.equal(new Set(value.map(v=>v.background)).size,1,name+' consistent grouped surfaces')
    assert.equal(await panel.evaluate(()=>document.documentElement.dataset.theme),name.startsWith('dark-')?'dark':'light')
    assert.equal(await panel.locator('.desktop-panel').evaluate(e=>getComputedStyle(e).filter),'none')
    assert.equal(await panel.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name+' overflow')
    materials.push({name,cards:value});await panel.screenshot({path:join(output,name+'.png'),scale:'css'})
    if(process.env.PASTEL_REVIEW==='1')await captureContrast(panel,output,name)
    console.log('PASS',name,'grouped controls')
  }
  await capture('checkin','.period-ring')
  for(const [label,name,selector] of [['任务总览','tasks','.desktop-task'],['论文阅读','reading','.reading-paper'],['论文投稿','submissions','.submission-entry'],['GPU 监控','gpu','.gpu-device'],['Codex 额度','codex','.codex-window']]){
    await openShortcut(rail, label);await panel.locator(selector).first().waitFor();await capture(name,selector)
  }
  await openShortcut(rail, '打卡记录');await panel.getByRole('button',{name:'出差',exact:true}).click();await panel.getByRole('dialog').waitFor();await panel.waitForTimeout(650);await panel.screenshot({path:join(output,'edit-trip.png'),scale:'css'})
  await rail.mouse.move(1,1);await rail.waitForTimeout(400);await rail.screenshot({path:join(output,'rail.png'),scale:'css'})
  await panel.getByRole('button',{name:'关闭面板',exact:true}).click()
  await api(()=>window.workbench.updateWidgetPreferences({theme:'midnight'}))
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('widget.html')).showInactive())
  for(const [,name,selector] of [['打卡记录','checkin','.period-ring'],['任务总览','tasks','.desktop-task'],['论文阅读','reading','.reading-paper'],['论文投稿','submissions','.submission-entry'],['GPU 监控','gpu','.gpu-device'],['Codex 额度','codex','.codex-window']]){
    if(name!=='checkin')unwrap(await panel.evaluate(kind=>window.workbench.openDesktopPanel(kind),name));await panel.locator(selector).first().waitFor();await capture('dark-'+name,selector)
  }
  assert.deepEqual(errors,[]);writeFileSync(join(output,'result.json'),JSON.stringify({materials,errors},null,2))
}finally{await app.close()}
