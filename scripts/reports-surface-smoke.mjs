import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { _electron as electron } from 'playwright'
import { resolve, join } from 'node:path'
import { captureContrast } from './ui-contrast-capture.mjs'

const output=resolve('test-results/report-surface',String(Date.now()))
mkdirSync(output,{recursive:true})
const env={...process.env,WORKBENCH_DATA_DIR:join(output,'profile'),WORKBENCH_DISABLE_WIDGET_AUTO:'1',
  WORKBENCH_DISABLE_ARXIV_AUTO:'1',WORKBENCH_DISABLE_GPU_AUTO:'1',WORKBENCH_DISABLE_CODEX_AUTO:'1',
  WORKBENCH_DISABLE_NOTIFICATIONS:'1',WORKBENCH_DISABLE_METADATA_AUTO:'1',WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1'}
delete env.ELECTRON_RUN_AS_NODE
const source=readFileSync('tests/fixtures/translation-check.pdf')
const inputs=Array.from({length:12},(_,i)=>{
  const path=join(output,'实验文献 '+(i+1)+'.pdf')
  writeFileSync(path,Buffer.concat([source,Buffer.from('\n% Report fixture '+i+'\n')]))
  return path
})
const executablePath=process.env.WORKBENCH_TEST_EXECUTABLE
const app=await electron.launch(executablePath?{executablePath,args:[],env}:{args:['.'],env})
app.context().setDefaultTimeout(10000)
const page=await app.firstWindow()
const errors=[]
page.on('pageerror',error=>errors.push(error.message))
const resize=async(w,h)=>app.evaluate(({BrowserWindow},size)=>{
  const window=BrowserWindow.getAllWindows()[0]
  window.setContentSize(...size)
  window.webContents.setBackgroundThrottling(false)
  window.showInactive()
},[w,h])
const button=name=>page.getByRole('button',{name,exact:true})
const shot=async name=>{
  await page.mouse.move(130,20)
  await page.waitForTimeout(730)
  await page.screenshot({path:join(output,name+'.png'),scale:'css'})
  await captureContrast(page,output,name)
  assert.deepEqual(await page.locator('.report-goals,.goal-ledger,.report-goal,.report-goal-value,.report-activity-layout,.report-local-period,.report-day-detail').evaluateAll(elements=>elements.filter(el=>el.clientWidth>0 && el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[])
}
try{
  console.log(output)
  await page.getByRole('heading',{name:'今日计划'}).waitFor()
  await resize(1600,1000)
  await page.evaluate(async files=>{
    const w=window.workbench
    const ok=result=>{if(!result.ok) throw Error(result.error.message);return result.data}
    const current=new Date()
    const date=d=>[current.getFullYear(),String(current.getMonth()+1).padStart(2,'0'),String(d).padStart(2,'0')].join('-')
    const project=ok(await w.createProject({name:'图像与光谱研究',colorKey:'blue',description:''}))
    const settings=ok(await w.researchReport()).settings
    settings.goals.month.tasks=15
    settings.goals.month.papers=20
    ok(await w.saveReportSettings(settings))
    for(let i=0;i<12;i++){
      const task=ok(await w.createTask({title:'整理第 '+(i+1)+' 组试验结果',projectId:project.id,scheduledDate:date(current.getDate())}))
      ok(await w.completeTask(task.id,true))
    }
    ok(await w.importPapers(files,null,false))
    const papers=ok(await w.librarySnapshot()).papers
    for(const [i,paper] of papers.entries()){
      const title=['Learning Spectral Context from Sparse Annotations','壁画颜料识别中的多尺度空间信息','Domain Adaptation for Remote Sensing'][i%3]
      ok(await w.updatePaper(paper.id,{title,authors:'X. Chen, R. Zhang',readingStatus:'done'}))
      ok(await w.saveReadingDate({paperId:paper.id,date:date([1,2,3,3,5,7,7,7,9,11,12,12][i])}))
    }
    for(let d=1;d<=13;d++)ok(await w.saveCheckin({date:date(d),startTime:'08:30',endTime:['12:45','18:40','17:30','20:10','14:45'][d%5],endsNextDay:false,notes:d%2?'完成批量实验和分析':'阅读文献并补充笔记'}))
    for(const m of [1,2,3,5,6,7,9,10,11,12])ok(await w.saveStipend({receivedOn:current.getFullYear()+'-'+String(m).padStart(2,'0')+'-01',source:'助研津贴',amountCents:(1500+m*50)*100,notes:''}))
  },inputs)
  await page.reload()
  await page.getByRole('heading',{name:'今日计划'}).waitFor()
  await button('研究报表').click()
  await page.locator('[data-orbit="tasks"]').waitFor()
  await page.waitForFunction(()=>document.querySelector('.report-goal[data-metric="papers"] .goal-percent')?.textContent==='60%')
  await shot('overview')
  const progress=()=>page.locator('.goal-orbit-value').evaluateAll(nodes=>nodes.map(node=>Number(node.getAttribute('stroke-dashoffset'))))
  const before=await progress()
  assert.equal(before[0],20)
  assert.equal(before[1],40)
  assert.ok(before[2]>0&&before[2]<100)
  // Compare each marker with the end of the painted SVG arc in viewport coordinates.
  const markers=await page.locator('.goal-orbit-value').evaluateAll(arcs=>arcs.map(arc=>{
    const fraction=1-Number(arc.getAttribute('stroke-dashoffset'))/100
    const mark=arc.parentElement.querySelector('.orbit-end')
    if(fraction<=.04||fraction>=.96)return !mark
    if(!mark||Number(getComputedStyle(mark).opacity)<.5)return false
    const tip=arc.getPointAtLength(arc.getTotalLength()*fraction).matrixTransform(arc.getScreenCTM())
    const point=new DOMPoint(mark.cx.baseVal.value,mark.cy.baseVal.value).matrixTransform(mark.getScreenCTM())
    return Math.hypot(point.x-tip.x,point.y-tip.y)<1
  }))
  assert.deepEqual(markers,[true,true,true])
  await page.locator('.report-goal[data-metric="papers"]').hover()
  await page.waitForTimeout(270)
  assert.equal(await page.locator('[data-orbit="papers"] .orbit-end').evaluate(el=>getComputedStyle(el).opacity),'1')
  await page.screenshot({path:join(output,'papers-active.png'),scale:'css'})
  await page.locator('.report-goal[data-metric="tasks"]').getByRole('button',{name:'按周'}).click()
  const after=await progress()
  assert.deepEqual(after.slice(1),before.slice(1))
  await page.locator('.report-goal[data-metric="tasks"]').getByRole('button',{name:'按月'}).click()
  await page.locator('#report-checkins').evaluate(el=>el.scrollIntoView({block:'start'}))
  await shot('checkins')
  await page.locator('#report-finance').evaluate(el=>el.scrollIntoView({block:'start'}))
  await shot('income')
  await button('深色模式').click()
  await page.locator('#report-goals').evaluate(el=>el.scrollIntoView({block:'start'}))
  await resize(1440,900)
  await shot('dark')
  await resize(1100,700)
  await shot('laptop')
  assert.deepEqual(errors,[])
  console.log('PASS actual ring lengths, independent goals, activity, daily records and annual totals in both themes')
} catch(error){
  await page.screenshot({path:join(output,'issue.png'),scale:'css'})
  throw error
} finally {await app.close()}
