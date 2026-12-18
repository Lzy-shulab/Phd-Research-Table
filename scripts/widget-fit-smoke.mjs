import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { _electron as electron } from 'playwright'
import { inspectContentFit } from './inspect-content-fit.mjs'

const output=resolve(process.env.WIDGET_SHOTS ?? 'test-results/widget-fit',String(Date.now()))
mkdirSync(output,{recursive:true})
const env={...process.env,WORKBENCH_DATA_DIR:join(output,'profile')}
for(const part of ['WIDGET_AUTO','GPU_AUTO','CODEX_AUTO','NOTIFICATIONS','ARXIV_AUTO','METADATA_AUTO','ENCOURAGEMENT_AUTO'])
  env['WORKBENCH_DISABLE_'+part]='1'
delete env.ELECTRON_RUN_AS_NODE
const exe=process.env.WORKBENCH_TEST_EXECUTABLE
const app=await electron.launch(exe?{executablePath:resolve(exe),env,args:['--workbench']}:{args:['.'],env})
const errors=[],issues=[]
app.context().setDefaultTimeout(6500)
app.context().on('weberror',event=>errors.push(event.error().message))
console.log(output)
let panel
try {
  const main=await app.firstWindow()
  await main.locator('.planner-workspace').waitFor()
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),env.WORKBENCH_DATA_DIR)
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].hide())
  const invoke=async (method,...args)=>{
    const reply=await main.evaluate(([key,args])=>window.workbench[key](...args),[method,args])
    assert.ok(reply.ok,reply.error?.message)
    return reply.data
  }
  await invoke('setMotionPreference','reduced')
  const today=new Date().toLocaleDateString('en-CA')
  const text='HyperspectralMultispectralImageFusionWithMultipleObservationsAndTemporalConstraints'
  const project=await invoke('createProject',{name:'实验组 '+text,description:'',colorKey:'sage'})
  await invoke('createTask',{title:'整理数据 '+text,projectId:project.id,scheduledDate:today,startTime:'10:00',endTime:'12:00',dueDate:today})
  await invoke('createSubmission',{title:'A cross-domain study of '+text,journal:'Journal of Research and Remote Sensing', manuscriptId:text,
    stages:['Submission received','Technical check passed','Editorial assignment','With Journal Administrator','Peer review'].map((name,i)=>({name,occurredOn:'2026-11-1'+i})),
    reminderEnabled:false,reminderDays:3,notes:'实验记录 '+text,revisionDueDate:'2027-01-01'})
  await invoke('importPapers',[resolve('tests/fixtures/translation-check.pdf')],null,false)
  const paper=(await invoke('librarySnapshot')).papers[0]
  await invoke('updatePaper',paper.id,{title:'Multispectral imaging '+text})
  const open=async id=>{
    await invoke('openDesktopPanel',id)
    if(!panel) {
      panel=app.windows().find(p=>p.url().includes('widget.html'))??await app.waitForEvent('window')
    }
    await panel.locator('[data-desktop-page="'+id+'"] .desktop-header').waitFor()
    await panel.waitForTimeout(240)
  }
  const shot=async id=>{
    await panel.waitForTimeout(170)
    const results=await panel.evaluate(inspectContentFit)
    await panel.screenshot({path:join(output,id+'.png'),animations:'disabled',scale:'css'})
    const scrolls=await panel.evaluateHandle(()=>{
      const root=document.querySelector('.widget-sheet') ?? document.querySelector('.desktop-panel') ?? document.body
      const areas=Array.from(root.querySelectorAll('*')).filter(el=>
        el.clientHeight && el.scrollHeight>el.clientHeight+1 && /auto|scroll/.test(getComputedStyle(el).overflowY) && !el.matches('textarea'))
      return areas.map(el=>{
        const start=el.scrollTop
        el.scrollTo({top:el.scrollHeight,behavior:'instant'})
        return {el,start}
      })
    })
    if(await scrolls.evaluate(items=>items.length)) {
      for(const issue of await panel.evaluate(inspectContentFit)) if(!results.includes(issue))results.push(issue)
      await scrolls.evaluate(items=>items.forEach(({el,start})=>el.scrollTo({top:start,behavior:'instant'})))
    }
    await scrolls.dispose()
    if(results.length)issues.push([id,...results])
    console.log('FIT',id,results.join(', '))
  }
  const sheet=async(selector,name)=>{
    await panel.locator(selector).first().click()
    await panel.getByRole('dialog').waitFor()
    await shot(name)
    if (name==='task-edit') {
      await panel.locator('.widget-task-more').click()
      await panel.locator('.widget-task-details').scrollIntoViewIfNeeded()
      await shot('task-details')
    }
    await panel.keyboard.press('Escape')
    await panel.getByRole('dialog').waitFor({state:'hidden'})
  }
  const send=async(channel,payload)=>app.evaluate(({BrowserWindow},[event,data])=>{
    BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('widget.html')).webContents.send(event,data)
  },[channel,payload])
  await open('checkin')
  await shot('checkin')
  const range=panel.getByRole('button',{name:'选择统计月份'})
  await range.click()
  await shot('period')
  await range.click()
  for(const [label,name] of [['查看本周打卡','week'],['查看本月打卡','month'],['填写打卡起止时间','time'],['面板设置','settings'],['设置天气城市','city']])
    await sheet('button[aria-label="'+label+'"]',name)
  await sheet('.desktop-checkin-actions button:first-child','trip')
  await sheet('.desktop-checkin-actions button:nth-child(2)','leave')
  await panel.locator('[aria-label=心流模式]').click()
  await shot('focus')
  await panel.locator('[aria-label=结束心流]').click()
  await open('tasks')
  await panel.locator('.desktop-task-title button').first().waitFor()
  await shot('tasks')
  await sheet('.desktop-task-title button','task-edit')
  await open('submissions')
  await panel.locator('.desktop-submission-heading').first().click()
  await shot('timeline')
  await sheet('.submission-edit-action','submission-edit')
  await sheet('.submission-website-actions button','journal')
  await open('reading')
  await panel.getByRole('button',{name:'展开目录'}).click()
  await shot('reading')
  await open('gpu')
  const now=new Date().toISOString()
  const gpu=(await panel.evaluate(()=>window.workbench.gpuMonitor())).data
  const team=['用户一',text,'用户三']
  await send('gpu:changed',{...gpu,auth:'ready',error:null,total:1,busy:1,updatedAt:now,teamMembers:team,
    servers:[{id:'one',name:'研究机组 '+text,devices:[{id:'example',name:'NVIDIA GeForce RTX 4090',index:0,state:'busy',owners:team,workloads:12,memoryUsedMb:18000,memoryTotalMb:24000,utilization:65}]}],
    cpolar:{...gpu.cpolar,checkedAt:now,tunnels:[{id:'one',protocol:'tcp',name:'实验服务器 '+text,status:'online',url:'tcp://'+text+'.example.test:20126'}]}})
  await shot('gpu-server')
  await panel.locator('.gpu-owner-edit').click()
  await shot('gpu')
  await panel.locator('.gpu-owner-edit').click()
  await panel.getByRole('tab',{name:'Cpolar'}).click()
  await shot('cpolar')
  await sheet('button[aria-label="GPU 自动登录设置"]','gpu-login')
  await open('codex')
  await send('codex:usage-changed',{windows:[{remainingPercent:100,label:'5 小时',resetsAt:Date.now()},{remainingPercent:23,label:'每周',resetsAt:Date.now()}],updatedAt:now,availableResetCredits:3,resetExpirations:[Date.now()]})
  await panel.locator('.codex-reset-toggle').click()
  await shot('codex')
  await open('more')
  await shot('manage')
  await invoke('updateWidgetPreferences',{scale:0.65,theme:'midnight'})
  await shot('manage-small')
  for (const id of ['tasks','submissions','reading','checkin']) {
    await open(id)
    await shot(id+'-small')
  }
  assert.deepEqual(errors,[])
  if(!process.env.FIT_REPORT) assert.deepEqual(issues,[])
} catch(e) {
  if(panel)await panel.screenshot({path:join(output,'error.png')}).catch(()=>{})
  throw e
} finally { await app.close() }
