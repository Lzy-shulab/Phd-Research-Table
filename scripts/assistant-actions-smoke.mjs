// Exercise renderer interactions with isolated IPC replies. This test never
// starts a model turn, touches the real clipboard or initiates an update.
import assert from 'node:assert/strict'
import { _electron as electron } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const root = resolve('test-results/assistant-actions', String(Date.now()))
mkdirSync(root, { recursive:true })
const env = { ...process.env, WORKBENCH_DATA_DIR:join(root, 'profile'), WORKBENCH_DISABLE_WIDGET_AUTO:'1',
  WORKBENCH_DISABLE_CODEX_AUTO:'1', WORKBENCH_DISABLE_GPU_AUTO:'1', WORKBENCH_DISABLE_METADATA_AUTO:'1',
  WORKBENCH_DISABLE_ENCOURAGEMENT_AUTO:'1', WORKBENCH_DISABLE_NOTIFICATIONS:'1', WORKBENCH_DISABLE_ARXIV_AUTO:'1' }
delete env.ELECTRON_RUN_AS_NODE
const exe = process.env.WORKBENCH_TEST_EXECUTABLE
const app = await electron.launch(exe ? { executablePath: resolve(exe), args:['--workbench'], env } : { args:['.', '--workbench'], env })
app.context().setDefaultTimeout(10000)
const errors = []
try {
  const page=await app.firstWindow()
  page.on('pageerror',error=>errors.push(error.message))
  await page.getByRole('heading',{ name:'今日计划',exact:true }).waitFor()
  await app.evaluate(({ipcMain})=>{
    const answer = data=>({ok:true,data})
    const failed = message=>({ok:false,error:{ code:'UNAVAILABLE',message }})
    const stub = (name,handler)=>{ipcMain.removeHandler(name);ipcMain.handle(name,handler)}
    let catalogReady = false
    stub('workbench-codex:models',()=>{
      if (!catalogReady) return failed('本地模型正在准备')
      return answer([{id:'fixture-model',name:'示例模型',efforts:['medium','high']}])
    })
    globalThis.enableCatalog = () => { catalogReady=true }
    const pause = time=>new Promise(done=>setTimeout(done,time))
    let stop
    stub('workbench-codex:send',async (event,{id,model,text})=>{
      globalThis.modelUsed = model
      if (text==='中止演示') return new Promise(resolve=>{stop=()=>resolve(answer({interrupted:true}))})
      if (text==='重试演示') return failed('本地服务未能响应')
      const emit = payload=>event.sender.send('workbench-codex:event', {id,...payload})
      const action = {kind:'action',itemId:'list',text:'读取计划'}
      emit({...action,phase:'running'})
      await pause(150)
      emit({...action,phase:'done',detail:'已找到 2 项任务'})
      emit({kind:'delta',itemId:'reply',text:'已整理'})
      await pause(250)
      emit({kind:'message',itemId:'reply',text:'已整理 **2 项任务**。'})
      return answer({interrupted:false})
    })
    stub('workbench-codex:interrupt',()=>{stop();return answer()})
    stub('workbench-codex:copy',(_,text)=>{globalThis.copiedReply=text;return answer()})
    stub('workbench-codex:reset',()=>answer())
    let attempts=0
    stub('update:snapshot',()=>answer({state:'idle',message:''}))
    stub('update:prepare',async event=>{
      if (++attempts===1) return failed('模拟连接失败')
      event.sender.send('update:changed',{state:'downloading',progress:53})
      await pause(360)
      return answer({state:'ready',message:'示例更新已就绪'})
    })
    stub('update:install',()=>failed('模拟安装已取消'))
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const nav=name=>page.getByRole('navigation',{name:'科研工作空间'}).getByRole('button',{name,exact:true}).click()
  await nav('小研 AI')
  await button('重新连接').waitFor()
  await app.evaluate(()=>globalThis.enableCatalog())
  await button('重新连接').click()
  await page.locator('.codex-cli-status[data-state=ready]').waitFor()
  await page.getByRole('combobox',{name:'Codex 模型'}).click()
  await page.getByRole('option',{name:'示例模型'}).click()
  const field = page.getByLabel('发给小研的消息')
  await button('梳理今天的任务').click()
  assert.match(await field.inputValue(),/优先级/)
  await field.press('Shift+Enter')
  const draft = await field.inputValue()
  assert.ok(draft.endsWith('\n'))
  await nav('研究计划')
  await page.getByRole('heading',{name:'今日计划'}).waitFor()
  await nav('小研 AI')
  assert.equal(await field.inputValue(),draft)
  await field.press('Enter')
  await page.locator('.codex-answer.is-streaming').waitFor()
  await button('完成 1 项工作台操作').click()
  await page.getByText('已找到 2 项任务',{exact:true}).waitFor()
  await page.locator('.codex-answer strong').filter({hasText:'2 项任务'}).waitFor()
  await button('复制回复').click()
  await button('已复制回复').waitFor()
  assert.equal(await app.evaluate(()=>globalThis.copiedReply),'已整理 **2 项任务**。')
  assert.equal(await app.evaluate(()=>globalThis.modelUsed),'fixture-model')
  console.log('PASS reconnect, model selection, draft, streaming, activity and copy')
  await field.fill('中止演示')
  await button('发送给小研').click()
  await button('停止回复').click()
  await page.getByText('本轮已停止').waitFor()
  await field.fill('重试演示')
  await field.press('Enter')
  await button('放回输入框').click()
  assert.equal(await field.inputValue(),'重试演示')
  await page.screenshot({path:join(root,'chat.png'),scale:'css'})
  await button('新对话').click()
  await button('查看昨天的打卡').waitFor()
  assert.equal(await field.inputValue(),'')
  assert.equal(await page.locator('.codex-turn').count(),0)
  console.log('PASS stop, error recovery and new chat')
  await nav('设置')
  await button('软件更新').click()
  await button('检查并下载更新').click()
  await page.getByText('模拟连接失败',{exact:true}).waitFor()
  await button('检查并下载更新').click()
  assert.ok(await button('正在下载 53%').isDisabled())
  await button('重启并更新').click()
  await page.getByText('模拟安装已取消',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS update controls with simulated errors and progress')
}finally{await app.close()}
