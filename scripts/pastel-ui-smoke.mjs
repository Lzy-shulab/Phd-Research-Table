import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { captureContrast } from './ui-contrast-capture.mjs'

const output=resolve(process.env.PASTEL_OUTPUT || 'tmp/workbench-pastel-v0.8.72/ui')
mkdirSync(output,{recursive:true})
const env={...process.env,WORKBENCH_DATA_DIR:output+'/profile',WORKBENCH_DISABLE_GPU_AUTO:'1',WORKBENCH_DISABLE_ARXIV_AUTO:'1',WORKBENCH_DISABLE_METADATA_AUTO:'1',WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1',WORKBENCH_DISABLE_NOTIFICATIONS:'1',WORKBENCH_DISABLE_LEGACY_TRANSLATION_ENGINE:'1'}
delete env.ELECTRON_RUN_AS_NODE
const exe=process.env.WORKBENCH_TEST_EXECUTABLE
const app=await electron.launch({executablePath:resolve(exe || 'node_modules/electron/dist/electron.exe'),args:exe?['--workbench']:['.','--workbench'],env})
app.context().setDefaultTimeout(15000)
const errors=[],captures=[],geometry=[]
const unwrap=r=>{assert.equal(r.ok,true,r.error?.message);return r.data}
try {
  await app.firstWindow()
  const page=app.windows().find(p=>p.url().includes('index.html'))
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  page.on('pageerror',e=>errors.push(e.message))
  await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html'));w.setContentSize(1600,1000);w.webContents.setBackgroundThrottling(false);w.showInactive()})
  const api=async(fn,arg)=>unwrap(await page.evaluate(fn,arg))
  await api(()=>window.workbench.setAppearance('light'))
  await api(()=>window.workbench.updateInterfacePreferences({background:'sage',fontSize:14,dockAutoHide:false}))
  if(!(await api(()=>window.workbench.bootstrap())).projects.length){
    const projects=[]
    for(const [name,colorKey] of [['多模态研究','sage'],['文献阅读','blue'],['论文写作','amber']])projects.push(await api(p=>window.workbench.createProject(p),{name,description:'隔离界面示例',colorKey}))
    for(const [i,title] of ['补充跨域实验','整理阅读笔记','完善方法部分'].entries())await api(p=>window.workbench.createTask(p),{title,projectId:projects[i].id,scheduledDate:new Date().toLocaleDateString('en-CA')})
    await api(p=>window.workbench.importPapers([p],null,false),resolve('tests/fixtures/translation-check.pdf'))
    const paper=(await api(()=>window.workbench.librarySnapshot())).papers[0]
    await api(p=>window.workbench.updatePaper(p,{title:'跨域表面缺陷识别的多模态表示学习',authors:'Research Group',journal:'Pattern Recognition',year:'2026'}),paper.id)
    for(const title of ['多模态表面缺陷识别','Robust Learning under Distribution Shift','Efficient Multimodal Representation'])await api(p=>window.workbench.createPublication(null,p),{title,authors:'Research Group',journal:'Pattern Recognition',publishedDate:'2026-10-01',doi:'',casPartition:'',jcrQuartile:'',notes:''})
    for(const [title,journal,revisionDueDate] of [['面向复杂工业场景的多模态表面缺陷识别','IEEE TII','2026-11-30'],['Robust Multimodal Perception','Pattern Recognition',null]])await api(p=>window.workbench.createSubmission(p),{title,journal,manuscriptId:'2026-1042',stages:[{name:'已投稿',occurredOn:'2026-10-01'},{name:revisionDueDate?'大修':'外审中',occurredOn:'2026-11-01'}],revisionDueDate,reminderEnabled:false,reminderDays:3,notes:'补充跨域实验，整理审稿意见。'})
  }
  await page.reload();await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  const capture=async name=>{
    await page.waitForTimeout(650)
    const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,stage:[...document.querySelectorAll('.workspace-stage')].filter(e=>!e.inert).map(e=>({opacity:getComputedStyle(e).opacity,filter:getComputedStyle(e).filter})),dock:[...document.querySelectorAll('.dock-item')].map(e=>({label:e.textContent,width:e.clientWidth,scroll:e.scrollWidth})),dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}}),width:innerWidth,height:innerHeight}))
    assert.equal(state.overflow,false,name+' viewport overflow')
    for(const stage of state.stage){assert.equal(stage.opacity,'1',name+' opacity');assert.equal(stage.filter,'none',name+' resting filter')}
    for(const button of state.dock)assert.ok(button.scroll<=button.width+1,name+' dock text '+button.label)
    for(const d of state.dialogs)assert.ok(d.left>=-1&&d.top>=-1&&d.right<=state.width+1&&d.bottom<=state.height+1,name+' dialog bounds')
    geometry.push({name,...state});captures.push(name)
    await page.screenshot({path:output+'/'+name+'.png',scale:'css'})
    if(process.env.PASTEL_REVIEW==='1')await captureContrast(page,output,name)
    console.log('CAPTURE',name)
  }
  const nav=async name=>{await page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name,exact:true}).click();await page.waitForTimeout(600)}
  await capture('01-today')
  await page.locator('.task-title').first().click();await capture('02-task-detail');await page.keyboard.press('Escape')
  const closeInspector=page.getByRole('button',{name:'关闭详情',exact:true});if(await closeInspector.count())await closeInspector.click()
  for(const view of ['全部任务','日历']){await page.getByRole('navigation',{name:'研究计划视图'}).getByRole('button',{name:new RegExp('^'+view)}).click();await capture('03-'+view)}
  await nav('文献阅读')
  await page.getByRole('group', { name: '文献显示方式' }).getByRole('button', { name: '平铺', exact: true }).click()
  await page.locator('.paper-card .pdf-cover img').first().evaluate(img => img.decode())
  await capture('04-library')
  await page.getByTestId('paper-card').getByRole('button',{name:'原文',exact:true}).click();await page.locator('.reader-dialog canvas').first().waitFor();await capture('05-reader');await page.keyboard.press('Escape')
  await page.getByTestId('paper-card').getByRole('button',{name:'中英摘要',exact:true}).click();await capture('05-overview');await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'文献翻译设置',exact:true}).click();await capture('05-translation-settings');await page.keyboard.press('Escape')
  for(const label of ['Arxiv Daily','Paper Daily']){await page.getByRole('button',{name:new RegExp('^'+label)}).first().click();await capture('05-'+label)}
  await nav('科研成果');await capture('06-outputs');await page.getByTestId('publication-book').first().click();await capture('07-publication-detail');await page.keyboard.press('Escape');await page.getByRole('button',{name:'添加成果',exact:true}).click();await capture('08-publication-edit');await page.keyboard.press('Escape')
  await nav('论文投稿');await capture('09-submissions');await page.getByRole('button',{name:/更新投稿/}).first().click();await capture('10-submission-edit');await page.keyboard.press('Escape')
  await nav('研究报表');await capture('11-reports')
  for(const label of ['研究趋势','研究打卡','津贴到账']){await page.getByRole('navigation',{name:'研究报表分类'}).getByRole('button',{name:label,exact:true}).click();await capture('12-'+label)}
  await nav('小研 AI');await capture('13-assistant')
  await nav('设置')
  const modes = page.getByRole('group',{name:'软件背景',exact:true})
  await modes.waitFor()
  assert.equal(await modes.getByRole('button').count(),3)
  assert.equal(await modes.getByRole('button',{name:'跟随系统',exact:true}).count(),1)
  assert.equal(await page.getByRole('button',{name:'上传背景',exact:true}).count(),0)
  await page.getByRole('button',{name:'极夜黑背景',exact:true}).click()
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark' && document.documentElement.dataset.background==='midnight')
  await page.getByRole('button',{name:'日光白背景',exact:true}).click()
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light' && document.documentElement.dataset.background==='default')
  for(const label of ['外观与显示','底部导航栏','桌面便签','手机同步','小研 AI 设置','全文翻译','文件与数据','软件更新']){await page.getByRole('navigation',{name:'设置分类'}).getByRole('button',{name:label,exact:true}).click();await capture('14-'+label.replaceAll('/','-'))}
  await api(()=>window.workbench.setAppearance('dark'));await api(()=>window.workbench.updateInterfacePreferences({fontSize:18}));await page.reload();await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')).setContentSize(1100,720))
  for(const label of ['研究计划','文献阅读','科研成果','论文投稿','研究报表','小研 AI','设置']){await nav(label);await capture('15-compact-dark-'+label)}
  await page.emulateMedia({reducedMotion:'reduce'});await nav('文献阅读');await capture('16-reduced-motion')
  assert.deepEqual(errors,[])
  writeFileSync(output+'/result.json',JSON.stringify({captures,geometry,errors},null,2))
  console.log(JSON.stringify({screenshots:captures.length,errors,output}))
} finally {await app.close()}
