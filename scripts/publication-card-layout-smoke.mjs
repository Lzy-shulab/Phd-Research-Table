import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { readFileSync,mkdirSync,writeFileSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { captureContrast } from './ui-contrast-capture.mjs'

const output=resolve(process.env.PUBLICATION_OUTPUT||'test-results/publication-card-layout',String(Date.now()))
mkdirSync(output,{recursive:true})
const fixtures=process.env.PUBLICATION_FIXTURES ? JSON.parse(readFileSync(resolve(process.env.PUBLICATION_FIXTURES),'utf8')) :
  Array.from({ length: 7 }, (_, index) => {
    const sourcePath=join(output,`fixture-${index}.pdf`)
    writeFileSync(sourcePath,Buffer.concat([readFileSync('tests/fixtures/translation-check.pdf'),Buffer.from('\n% Card '+index+'\n')]))
    return { sourcePath,input:{
      title: index % 2 ? '基于多源遥感数据的地表形变与城市群长期变化分析 '+index : 'Multi-seasonal mapping of fine-scale surface temperature from high-resolution Earth observations '+index,
      journal:'International Journal of Applied Earth Observation and Geoinformation',
      authors:'L. Chen, M. Wang, Y. Lin, S. Zhang, X. Hu and J. Wu',
      publishedDate:String(2026-index)+'-10-18',casPartition:'1区',jcrQuartile:'Q1',honors:['best-paper'],doi:'',notes:''
    }}
  })
const env={...process.env,WORKBENCH_DATA_DIR:join(output,'profile'),WORKBENCH_DISABLE_GPU_AUTO:'1',WORKBENCH_DISABLE_CODEX_AUTO:'1',WORKBENCH_DISABLE_ARXIV_AUTO:'1',WORKBENCH_DISABLE_METADATA_AUTO:'1',WORKBENCH_DISABLE_NOTIFICATIONS:'1',WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1'}
delete env.ELECTRON_RUN_AS_NODE
const exe=process.env.WORKBENCH_TEST_EXECUTABLE
const app=await electron.launch({executablePath:resolve(exe||'node_modules/electron/dist/electron.exe'),args:exe?['--workbench']:['.','--workbench'],env})
app.context().setDefaultTimeout(20000)
const errors=[],layouts=[]
const unwrap=r=>{assert.equal(r.ok,true,r.error?.message);return r.data}
try{
  await app.firstWindow();const page=app.windows().find(p=>p.url().includes('index.html'))
  page.on('pageerror',e=>errors.push(e.message))
  await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  if(!(unwrap(await page.evaluate(()=>window.workbench.librarySnapshot())).papers.some(p=>p.collection==='publication'))){
    for(const fixture of fixtures)unwrap(await page.evaluate(({sourcePath,input})=>window.workbench.createPublication(sourcePath||null,input),fixture))
  }
  unwrap(await page.evaluate(()=>window.workbench.updateInterfacePreferences({fontSize:14,dockAutoHide:false})))
  await page.reload();await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
  await page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name:'科研成果',exact:true}).click();await page.getByRole('button',{name:'平铺',exact:true}).click()
  const cards=page.getByTestId('publication-book')
  await cards.nth(fixtures.length-1).waitFor()
  const capture=async(name,width,height,appearance,fontSize,expectedColumns)=>{
    unwrap(await page.evaluate(size=>window.workbench.updateInterfacePreferences({fontSize:size}),fontSize))
    if(await page.evaluate(()=>document.documentElement.dataset.textSize)!==String(fontSize)){
      await page.reload();await page.getByRole('heading',{name:'今日计划',exact:true}).waitFor()
      await page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name:'科研成果',exact:true}).click();await page.getByRole('button',{name:'平铺',exact:true}).click();await cards.nth(fixtures.length-1).waitFor()
    }
    await page.waitForFunction(size=>document.documentElement.dataset.textSize===String(size),fontSize)
    await page.getByRole('button',{name:appearance==='dark'?'深色模式':'浅色模式',exact:true}).click()
    await page.waitForFunction(value=>document.documentElement.dataset.theme===value,appearance)
    await app.evaluate(({BrowserWindow},size)=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html'));w.setContentSize(...size);w.webContents.setBackgroundThrottling(false);w.showInactive()},[width,height])
    await page.locator('.library-scroll').evaluate(e=>{e.scrollTop=0})
    await page.waitForTimeout(650)
    const geometry=await page.evaluate(()=>{
      const elements=[...document.querySelectorAll('.publication-book')]
      const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}}
      return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,columns:getComputedStyle(document.querySelector('.book-shelf-books')).gridTemplateColumns.split(' ').length,cards:elements.map(e=>({box:rect(e),cover:rect(e.querySelector('.publication-cover')),title:rect(e.querySelector('.publication-card-title')),venue:rect(e.querySelector('.publication-card-venue')),footer:rect(e.querySelector('.publication-card-bottom')),authorsLines:getComputedStyle(e.querySelector('.publication-card-authors')).whiteSpace})),fit:[...document.querySelectorAll('.publication-cover img')].map(e=>getComputedStyle(e).objectFit)}
    })
    assert.equal(geometry.overflow,false,name+' viewport')
    assert.equal(geometry.columns,expectedColumns,name+' column count')
    assert.equal(geometry.cards.length,fixtures.length)
    for(const card of geometry.cards){
      assert.ok(card.box.height<360,name+' tall card '+card.box.height)
      assert.ok(card.title.x>card.cover.x+card.cover.width,name+' cover/text grouping')
      assert.ok(card.venue.y>=Math.max(card.title.y+card.title.height,card.cover.y+card.cover.height),name+' journal below title and cover')
      assert.ok(card.footer.y+card.footer.height<=card.box.y+card.box.height,name+' footer containment')
      assert.equal(card.authorsLines,'nowrap')
    }
    assert.ok(geometry.fit.every(fit=>fit==='contain'))
    layouts.push({name,...geometry})
    await page.screenshot({path:join(output,name+'.png'),scale:'css'})
    await captureContrast(page,output,name)
    console.log('PASS',name,'columns',geometry.columns,'card heights',geometry.cards.map(c=>Math.round(c.box.height)).join(','))
  }
  await capture('wide-dark',2048,1104,'dark',18,3)
  await capture('wide-light',2048,1104,'light',18,3)
  await capture('standard-dark',1440,900,'dark',18,2)
  await capture('compact-large-text',1100,760,'light',18,1)
  await cards.first().focus();await page.keyboard.press('Enter')
  const detail=page.getByTestId('publication-detail');await detail.waitFor()
  const firstTitle=await cards.first().getAttribute('aria-label')
  assert.equal(await detail.locator('.book-detail-title').textContent(),firstTitle.replace('查看成果 ',''))
  await page.keyboard.press('Escape');await detail.waitFor({state:'hidden'})
  assert.equal(await cards.first().evaluate(e=>document.activeElement===e),true)
  await cards.first().click();await detail.waitFor();await detail.getByRole('button',{name:'阅读论文',exact:true}).click()
  await page.locator('.reader-dialog canvas').first().waitFor();await page.keyboard.press('Escape')
  await page.getByLabel('搜索科研成果',{exact:true}).fill('no-matching-layout-test')
  assert.equal(await cards.count(),0)
  await page.getByLabel('搜索科研成果',{exact:true}).fill('')
  await cards.nth(fixtures.length-1).waitFor()
  assert.deepEqual(errors,[])
  writeFileSync(join(output,'result.json'),JSON.stringify({layouts,errors,checks:['long metadata layout','uncropped PDF covers','keyboard detail and focus return','real PDF reader','search and restore']},null,2))
}finally{await app.close()}
