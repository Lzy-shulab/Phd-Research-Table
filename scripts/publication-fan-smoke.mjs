import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { captureContrast } from './ui-contrast-capture.mjs'

const dir = resolve('test-results/publication-fan', String(Date.now()))
mkdirSync(dir, {recursive:true})
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const env = {
  ...process.env, WORKBENCH_DATA_DIR: join(dir, 'profile'), WORKBENCH_DISABLE_WIDGET_AUTO:'1',
  WORKBENCH_DISABLE_ARXIV_AUTO:'1', WORKBENCH_DISABLE_NOTIFICATIONS:'1', WORKBENCH_DISABLE_METADATA_AUTO:'1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1', WORKBENCH_DISABLE_GPU_AUTO:'1', WORKBENCH_DISABLE_CODEX_AUTO:'1'
}
delete env.ELECTRON_RUN_AS_NODE
const demoPDF = readFileSync(resolve('tests/fixtures/translation-check.pdf'))
const titles = [
  'Weakly Supervised Recognition of Mineral Pigments in Ancient Wall Paintings with Spatial and Spectral Priors',
  '基于跨域对齐的壁画高光谱数据恢复与颜料分布估计',
  'Few-Shot Classification with Local Spectral Context',
  'An Empirical Study of Distribution Shifts in Remote Sensing Scenes',
  '基于稀疏标注的高光谱影像分类',
  'Cross-scale Vision and Language Representations for Recognizing Subtle Material Differences in Fine-grained Heritage Imagery',
  'Sampling Across Scales for Transferable Multispectral Representations in Low-Resource Visual Recognition of Architectural Surfaces and Historic Pigments'
]
const app = await electron.launch(exe ? {executablePath:exe,args:[],env} : {args:['.'],env})
app.context().setDefaultTimeout(8500)
const page = await app.firstWindow()
const errors = []
page.on('pageerror', e=>errors.push(e.message))
const button = name => page.getByRole('button',{name,exact:true})
const card = page.getByTestId('publication-book')
const detail = page.getByTestId('publication-detail')
const title = page.locator('.fan-description h2 button')
const resize = (width, height) => app.evaluate(({ BrowserWindow }, size) => {
  const w = BrowserWindow.getAllWindows()[0]
  w.setContentSize(...size)
  w.webContents.setBackgroundThrottling(false)
  w.showInactive()
}, [width,height])
const unwrap = result => { assert.ok(result.ok, result.error?.message); return result.data }
const wait = (fn,arg) => page.waitForFunction(fn,arg,{timeout:7000})
const select = async index => {
  await wait(title=>document.querySelector('.fan-description h2 button')?.textContent===title,titles[index])
  await wait(() => {
    const element = document.querySelector('.fan-slot[data-side="front"]')
    if (!element) return false
    const m = new DOMMatrixReadOnly(getComputedStyle(element).transform)
    return Math.abs(m.b) < .001 && Math.abs(m.a - 1) < .001
  })
  assert.equal(await card.getAttribute('aria-label'),'查看成果 '+titles[index])
}
const snap = async (name, contrast=false) => {
  await page.mouse.move(28,21)
  await delay(320)
  await page.screenshot({path:join(dir,name+'.png'),scale:'css'})
  if (contrast) await captureContrast(page,dir,name)
}
const fit = async () => {
  const result = await page.evaluate(() => {
    const container=document.querySelector('.fan-stage').getBoundingClientRect()
    const caption=document.querySelector('.fan-caption')
    const cards=[...document.querySelectorAll('.fan-slot:not([inert])')].map(el=>el.getBoundingClientRect())
    const cta=document.querySelector('.fan-slot[data-side="front"] .fan-action')
    const action=cta.getBoundingClientRect()
    const controls=document.querySelector('.fan-page-control')?.getBoundingClientRect()
    return {
      overflow:document.documentElement.scrollWidth>innerWidth+1 || caption.scrollWidth>caption.clientWidth+1,
      actionClear:action.top>=cta.parentElement.getBoundingClientRect().bottom-1 &&
        (!controls || action.bottom<=controls.top+1) &&
        cta.contains(document.elementFromPoint(action.x+action.width/2,action.y+action.height/2)),
      edges:cards.every(box=>box.left>container.left-1 && box.right<container.right+1),
      accessible:[...document.querySelectorAll('.fan-page-control button')].every(node => {
        const b=node.getBoundingClientRect()
        return node.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
      }),
      overlap:Math.max(...cards.map(c=>c.bottom))>caption.getBoundingClientRect().top,
      titleHeight:document.querySelector('.fan-description h2 button').scrollHeight,
      visible:cards.length,
      covers:document.querySelectorAll('.fan-page').length,
      full:[...document.querySelectorAll('.fan-page img')].every(img=>getComputedStyle(img).objectFit==='contain')
    }
  })
  assert.equal(result.overflow,false)
  assert.ok(result.edges && result.accessible && result.actionClear && !result.overlap && result.full && result.covers<=3, JSON.stringify(result))
}
try {
  console.log(dir)
  await page.getByRole('heading',{name:'今日计划'}).waitFor()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await resize(1600,1000)
  for (let i=0;i<titles.length;i++) {
    const file=join(dir,'示例成果-'+i+'.pdf')
    if (i!==1) writeFileSync(file,Buffer.concat([demoPDF,Buffer.from('\n% Demo '+i+'\n')]))
    const input={
      title:titles[i], journal:['IEEE Transactions on Geoscience and Remote Sensing','遥感学报','Pattern Recognition',
        'International Journal of Applied Earth Observation and Geoinformation','中国图象图形学报','Remote Sensing of Environment',
        'IEEE Journal of Selected Topics in Applied Earth Observations and Remote Sensing'][i],
      authors:i===1 ? '林舒、叶青、王宜' : 'Z. Lin, Q. Ye, Y. Wang, C. Xu, R. Zhou, T. Chen and J. Sun',
      publishedDate:String(2026-i)+'-10-18', casPartition:i===1?'中文核心':'1区', jcrQuartile:i===1?'':'Q1',
      honors:i===0?['best-paper','cover-paper']:[],doi:'',notes:'隔离排版样例'
    }
    unwrap(await page.evaluate(([file,input])=>window.workbench.createPublication(file,input),[i===1?null:file,input]))
  }
  const enter = async () => {
    await page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name:'科研成果',exact:true}).click()
    await card.waitFor()
    await select(0)
    assert.equal(await page.locator('.fan-page').count(),0)
    const faces = await page.locator('.fan-slot:not([inert])').evaluateAll(slots => slots.map(slot => {
      const m = new DOMMatrixReadOnly(getComputedStyle(slot).transform)
      return { rotation: Math.round(Math.atan2(m.b,m.a)*180/Math.PI), aspect: slot.offsetWidth / slot.offsetHeight,
        pitch: Math.abs(m.e) / slot.offsetWidth, art: !!slot.querySelector('.issue-plate svg'),
        title: slot.querySelector('.issue-title')?.innerText, opacity: Number(getComputedStyle(slot).opacity) }
    }))
    assert.deepEqual(faces.map(face=>face.rotation),[-20,0,20])
    assert.ok(faces.every(face=>face.art && face.title && face.opacity===1 && Math.abs(face.aspect - .75)<.01),JSON.stringify(faces))
    assert.ok(Math.abs(faces[0].pitch - 1.404)<.02 && Math.abs(faces[2].pitch - 1.404)<.02)
    assert.ok(await page.locator('.fan-slot[inert]').evaluateAll(slots=>slots.every(slot=>Number(getComputedStyle(slot).opacity)===0)))
    await fit()
  }
  await enter()
  await snap('fan-posters',true)
  await button('显示 PDF 首页').click()
  await card.locator('img').first().evaluate(img=>img.decode())
  await snap('fan-light',true)
  const coverage = await card.evaluate(node => {
    const page = node.querySelector('.fan-page img').getBoundingClientRect()
    const face = node.getBoundingClientRect()
    return Math.min(page.width / face.width, page.height / face.height)
  })
  assert.ok(coverage > .98, 'The PDF should fill the face, with no inner frame')
  await fit()
  await button('下一篇成果').click()
  await select(1)
  await snap('fan-no-pdf',true)
  assert.equal(await card.locator('.issue-title').innerText(),titles[1])
  await card.locator('.fan-action').click()
  await detail.waitFor()
  await detail.getByRole('button',{name:'补充 PDF',exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await detail.waitFor({state:'detached'})
  await wait(()=>document.activeElement?.classList.contains('fan-card'))
  await page.keyboard.press('ArrowLeft')
  await select(0)
  await page.keyboard.press('End')
  await select(6)
  await snap('fan-long')
  await page.keyboard.press('ArrowRight')
  await select(0)
  await card.focus()
  await page.keyboard.press('Enter')
  await detail.waitFor()
  assert.equal(await detail.locator('.book-detail-title').innerText(),titles[0])
  const unfolding = await detail.evaluate(async node => {
    const page = node.querySelector('.book-title-page')
    const turning = page.getAnimations().some(a => a.animationName === 'turn-paper')
    const widths = []
    for (let start = performance.now(); performance.now() - start < 470;) {
      await new Promise(requestAnimationFrame)
      widths.push(node.getBoundingClientRect().width)
    }
    return { turning, expands: Math.max(...widths) - Math.min(...widths) > 1 }
  })
  assert.ok(unfolding.turning && unfolding.expands, JSON.stringify(unfolding))
  await snap('fan-detail')
  await detail.getByRole('button',{name:'阅读论文',exact:true}).click()
  await page.locator('.reader-dialog canvas').first().waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.reader-dialog').waitFor({state:'hidden'})
  await select(0)
  console.log('PASS artwork and long titles, no PDF, keyboard wrap, focus return and real document')
  const drag = async factor => {
    await wait(()=>{const node=document.querySelector('.fan-card[aria-current]'); const box=node.getBoundingClientRect();return node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))})
    const b = await card.boundingBox()
    const x = b.x+b.width/2, y=b.y+b.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+b.width*factor,y+4,{steps:15})
    await delay(120)
    await page.mouse.up()
  }
  await drag(-.48)
  await select(1)
  assert.equal(await detail.count(),0)
  await drag(.48)
  await select(0)
  await card.hover()
  await page.mouse.wheel(130,0)
  await select(1)
  const side = page.locator('.fan-slot[data-side="right"]:not([inert])')
  const box=await side.boundingBox()
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
  await select(2)
  await button('下一篇成果').evaluate(node=>{node.click();node.click();node.click()})
  await button('上一篇成果').evaluate(node=>{node.click();node.click()})
  await select(3)
  await fit()
  console.log('PASS horizontal drag and reverse, trackpad, side selection and rapid interruption')

  await button('平铺').click()
  assert.equal(await page.locator('.publication-book').count(),7)
  await button('扇形').click()
  await select(3)
  await button('显示成果海报').click()
  assert.equal(await page.locator('.fan-page').count(),0)
  await button('查看索引').click()
  await wait(()=>document.activeElement?.classList.contains('publication-list'))
  await button('返回卡片').click()
  await wait(()=>document.activeElement?.classList.contains('bookcase-heading'))
  const search=page.getByLabel('搜索科研成果',{exact:true})
  await search.fill('高光谱')
  await wait(()=>document.querySelectorAll('.fan-card').length===2)
  await snap('fan-pair')
  await fit()
  await search.fill('稀疏标注')
  await select(4)
  await snap('fan-single')
  assert.equal(await page.locator('.fan-nav').count(),0)
  await search.fill('不匹配任何一项')
  assert.equal(await card.count(),0)
  await search.fill('')
  await select(0)
  await page.getByLabel('科研成果排序',{exact:true}).selectOption('title')
  assert.equal(await page.getByTestId('publication-list-row').count(),7)
  await page.getByLabel('科研成果排序',{exact:true}).selectOption('newest')
  console.log('PASS filtering down to two, one and zero results, sorting, list, grid and selection retention')

  unwrap(await page.evaluate(()=>window.workbench.updateInterfacePreferences({fontSize:18})))
  await page.reload()
  await page.getByRole('heading',{name:'今日计划'}).waitFor()
  await button('深色模式').click()
  await wait(()=>document.documentElement.dataset.theme==='dark')
  await resize(2048,1104)
  await enter()
  await snap('fan-dark',true)
  await fit()
  await resize(1100,720)
  await snap('fan-compact-dark',true)
  await fit()
  await page.emulateMedia({reducedMotion:'reduce'})
  await card.focus()
  await page.keyboard.press('End')
  await select(6)
  await snap('fan-compact-long')
  await fit()
  assert.ok(await title.evaluate(node=>node.getBoundingClientRect().bottom <= node.closest('.library-scroll').getBoundingClientRect().bottom + 1), 'Full long title above the dock')
  await resize(1100,700)
  await snap('fan-smallest')
  await fit()
  assert.ok(await page.locator('.fan-citation').evaluate(node =>
    node.getBoundingClientRect().bottom <= node.closest('.library-scroll').getBoundingClientRect().bottom
  ), 'Journal, date and grades stay visible under a long title at 18px')
  assert.equal(await page.locator('.fan-card').evaluateAll(nodes=>nodes.some(node=>node.getAnimations().some(a=>a.playState==='running'))),false)
  await card.click()
  await detail.waitFor()
  const atRest = await detail.evaluate(async node => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const style = getComputedStyle(node)
    return { opacity: Number(style.opacity), widthRatio: node.getBoundingClientRect().width / node.offsetWidth,
      turns: node.getAnimations({subtree:true}).some(a=>a.animationName==='turn-paper') }
  })
  assert.ok(atRest.opacity === 1 && Math.abs(atRest.widthRatio - 1) < .005 && !atRest.turns, JSON.stringify(atRest))
  await page.keyboard.press('Escape')
  await detail.waitFor({state:'detached'})
  await select(6)
  console.log('PASS detail expansion and page turn, with live reduced-motion change and return to selected paper')
  assert.deepEqual(errors,[])
  console.log('PASS dark, large type, smallest desktop, no text clipping or unnecessary motion')
} catch(error) {
  await page.screenshot({path:join(dir,'review.png'),scale:'css'})
  console.log(errors)
  throw error
} finally { await app.close() }
