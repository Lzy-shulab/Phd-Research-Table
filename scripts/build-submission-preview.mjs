import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Pass the screenshot directories from the desktop, reader, pairing and mobile
// smoke runs in order. The resulting guide works locally with no server.
const root = fileURLToPath(new URL('../', import.meta.url))
const [desk, reader, pair, phone] = process.argv.slice(2)
if (!phone)
  throw Error('Expected desktop, journal reader, paired and mobile screenshot directories.')
const folder = resolve(root, 'docs/workbench-ui/v0.13.0')
const entries = [
  [
    '电脑工作台',
    [
      [
        desk,
        'desk',
        '按进度找稿件',
        '左侧按状态和期限筛选，中间选稿件，右侧查看返修截止日、完整历程和审稿意见。'
      ],
      [desk, 'board', '切换看板', '在同一批稿件中横向比较待返修、审稿中和跟进中的论文。'],
      [
        desk,
        'ten',
        '回看每次变化',
        '日期之间标出实际间隔。同一天的多个节点分别展示，选中任意一条可回看当时的状态。'
      ],
      [
        desk,
        'edit-review',
        '整理审稿意见',
        '粘贴意见或导入文本，逐条写回复、选择要关联的任务。保存后可按审稿人导出回复信草稿。'
      ],
      [
        desk,
        'search-review',
        '从搜索定位意见',
        '全局搜索可以匹配审稿意见。打开结果后直接查看对应稿件和条目。'
      ],
      [desk, 'small-dark', '紧凑窗口与夜间外观', '缩小窗口时，操作按钮换行，时间线随可用宽度折行。']
    ]
  ],
  [
    '网页识别',
    [
      [
        reader,
        'welcome',
        '打开期刊网页',
        '新增稿件点「AI 识别」，已有稿件点「识别网页」。输入期刊网址，在官网完成登录，或粘贴整页正文。'
      ],
      [
        reader,
        'review',
        '核对后保存',
        '打开稿件，展开完整历史，点「AI 识别整页」。核对左侧资料和右侧每条进度。示例中的稿件同一天两次进入外审，两次都保留。'
      ],
      [
        phone,
        'new-submission',
        '从手机发起',
        '在手机「新投稿」点「请电脑 AI 识别期刊网页」。让电脑工作台保持运行，两端登录同一账号并开启电脑自动同步。'
      ],
      [
        pair,
        'phone-waiting',
        '在电脑上确认',
        '电脑自动弹出识别窗口。核对后点「保存并传回手机」，手机会继续接收这次结果。'
      ],
      [
        pair,
        'returned-paper',
        '在手机上查看结果',
        '手机自动展开新稿件。示例的 8 条进度、稿件编号和返修截止日均随稿件一起返回。'
      ]
    ]
  ],
  [
    '安卓便签',
    [
      [
        phone,
        'submissions',
        '先看返修期限',
        '在投稿列表按题名、期刊或稿号搜索。返修中的稿件显示截止日和剩余天数。'
      ],
      [
        phone,
        'timeline',
        '展开投稿时间线',
        '选择「更新进度」手动补录，或点「同步期刊」查询网站。点击时间线中的节点，可以改名和调整日期。'
      ],
      [
        phone,
        'revision-tasks',
        '完成返修任务',
        '手机显示主动关联的任务。勾选后点「更新」，电脑上对应审稿意见的完成状态也会更新。'
      ],
      [
        phone,
        'submissions-dark',
        '夜间浏览',
        '夜间用亮蓝标出操作、橙色标出返修期限，标题、期刊和进度保持同一阅读顺序。'
      ],
      [
        phone,
        'tasks-393',
        '查看当天安排',
        '日程上方的 24 小时时间尺显示各项目的任务分布，与桌面今日计划使用同一时间划分。'
      ]
    ]
  ]
].map(([label, items]) => ({
  label,
  items: items.map(([directory, name, title, guide]) => ({
    title,
    guide,
    phone: directory === phone || directory === pair,
    src: 'data:image/png;base64,' + readFileSync(join(directory, name + '.png')).toString('base64')
  }))
}))
const output = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>论文投稿 · 工作台与安卓便签</title>
<style>
:root{--bg:#fff;--text:#182224;--muted:#53646b;--accent:#006c66;--active:#e4f3f1;--line:#dfe7e6;--canvas:#f2f5f5;--pad:clamp(18px,2.4vw,44px)}
@media(prefers-color-scheme:dark){:root{--bg:#131619;--text:#f7f8fa;--muted:#a4b3c0;--accent:#8bc4ff;--active:#233849;--line:#313b43;--canvas:#0b0e10}}
*{box-sizing:border-box}
body{margin:0;font:15px/1.6 system-ui,"Microsoft YaHei UI",sans-serif;color:var(--text);background:var(--bg);height:100dvh;display:grid;grid-template-rows:auto minmax(0,1fr)}
h1,h2,p{margin:0}
button{font:inherit;cursor:pointer;color:inherit;border:0;border-radius:10px;white-space:nowrap;background:none;padding:8px 14px}
button:hover{background:var(--canvas)}button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
header,.brand,nav,.pager,.frame-foot{display:flex;align-items:center}
header{justify-content:space-between;gap:20px;padding:18px var(--pad);border-bottom:1px solid var(--line)}
.brand{gap:14px}.brand svg{color:var(--accent)}h1{font-size:1.35rem;letter-spacing:-.03em}
.brand p,.frame-foot,.pager span{color:var(--muted);font-size:.84rem}nav{background:var(--canvas);padding:4px;border-radius:13px;gap:3px}nav button{font-size:.94rem;font-weight:560}nav button[aria-pressed=true]{background:var(--bg);color:var(--accent);box-shadow:0 1px 4px #143b391c}
main{display:grid;grid-template-columns:clamp(250px,22vw,325px) minmax(0,1fr);min-height:0}
aside{display:flex;flex-direction:column;gap:24px;min-width:0;padding:var(--pad);overflow:auto;border-right:1px solid var(--line)}
#chapters{display:grid;gap:3px}#chapters button{display:flex;text-align:left;align-items:center;gap:15px;padding:11px}
#chapters span{font-variant-numeric:tabular-nums;font-size:.84rem;color:var(--muted)}
#chapters button[aria-pressed=true]{background:var(--active);color:var(--accent);font-weight:640}
#chapters button[aria-pressed=true] span{color:inherit}
summary{display:block}#notes{border-top:1px solid var(--line);padding-top:22px}
h2{font-size:1.22rem;margin-bottom:8px}
#guide{color:var(--muted);text-wrap:pretty;line-height:1.85}
.pager{justify-content:space-between;gap:8px;margin-top:auto}.pager button,dialog button{border:1px solid var(--line);background:var(--bg)}
.pager button:hover,dialog button:hover{background:var(--active)}.pager span{font-variant-numeric:tabular-nums}
article{min-height:0;min-width:0;background:var(--canvas);padding:var(--pad) var(--pad) 14px;display:grid;grid-template-rows:minmax(0,1fr) auto;gap:12px}
#view{display:flex;align-items:center;justify-content:center;min-height:0;min-width:0;padding:0;width:100%;height:100%;cursor:zoom-in}
#view img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;border-radius:13px;box-shadow:0 1px 3px #18272720,0 12px 32px #18272712}
#view .phone{border-radius:22px}
.frame-foot{justify-content:space-between;gap:10px;flex-wrap:wrap}.frame-foot button{padding:3px;color:var(--accent)}
dialog{width:100vw;height:100dvh;max-width:none;max-height:none;background:var(--canvas);margin:0;padding:0;border:0;overflow:auto}
dialog::backdrop{background:#0f1518ce}dialog button{position:fixed;right:15px;top:14px;z-index:1;box-shadow:0 3px 10px #0002}
dialog img{display:block;margin:0 auto;min-width:min(100%,540px);cursor:zoom-out}
@media(max-width:820px){
header{padding:12px 16px;gap:13px;flex-wrap:wrap}.brand{gap:9px}.brand svg{width:24px}.brand p{font-size:.76rem}
header h1{font-size:1.1rem}nav{flex:1 1 auto;justify-content:space-around}nav button{flex:1;font-size:.85rem;padding:7px}
main{display:contents}body{grid-template-rows:auto auto minmax(220px,1fr)}aside{border:none;padding:10px 15px 15px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;overflow:visible}
#chapters{grid-column:1/-1;display:flex;overflow:auto;gap:5px;padding:4px 0}#chapters button{padding:6px 11px;font-size:.89rem}#chapters button span{display:none}
#notes{border:none;padding:0}h2{font-size:1.06rem;margin:0 0 4px}#guide{font-size:.86rem;line-height:1.58}
.pager{align-self:start;margin-top:0;gap:5px}.pager span{display:none}.pager button{font-size:0;padding:0;width:35px;height:34px}.pager button::after{font-size:1.15rem;content:'←'}.pager button+span+button::after{content:'→'}
article{padding:13px 15px 9px;gap:9px}.frame-foot{font-size:.77rem}
}
@media(max-width:520px){nav{width:100%}.brand>div{display:flex;align-items:baseline;flex-wrap:wrap;gap:10px}.brand p{font-size:.72rem}}
</style>
</head>
<body>
<header>
  <div class="brand">
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2" aria-hidden="true">
      <path d="M32 4 5 15l11 5 5 11L32 4ZM16 20 32 4M4 26l4-4m1 8 4-4"/>
    </svg>
    <div><h1>论文投稿</h1><p>工作台 0.13.0 · 科研便签 0.9.0</p></div>
  </div>
  <nav aria-label="选择预览内容"></nav>
</header>
<main>
  <aside>
    <div id="chapters" role="group" aria-label="选择画面"></div>
    <div id="notes" aria-live="polite"><h2></h2><p id="guide"></p></div>
    <div class="pager"><button id="prev" aria-label="上一张">上一张</button><span id="counter"></span><button id="next" aria-label="下一张">下一张</button></div>
  </aside>
  <article>
    <button id="view" aria-label="放大查看当前界面"><img id="current" alt=""></button>
    <div class="frame-foot"><span>离线预览 · 示例稿件</span><button id="zoom">查看原图 ↗</button></div>
  </article>
</main>
<dialog aria-label="放大界面"><button id="close">关闭</button><img alt=""></dialog>
<script>
const library=${JSON.stringify(entries)}
const el=selector=>document.querySelector(selector)
let group=0,index=0
function add(parent,title,action,number){
  const button=document.createElement('button')
  if(number!==undefined){
    const mark=document.createElement('span')
    mark.textContent=String(number+1).padStart(2,'0')
    mark.ariaHidden='true'
    button.append(mark)
  }
  button.append(title)
  button.onclick=action
  parent.append(button)
}
function show(value){
  const rows=library[group].items
  index=(value+rows.length)%rows.length
  const selected=rows[index]
  const buttons=el('#chapters').children
  Array.from(buttons).forEach((btn,i)=>btn.setAttribute('aria-pressed',i===index))
  el('h2').textContent=selected.title
  el('#guide').textContent=selected.guide
  el('#counter').textContent=(index+1)+' / '+rows.length
  const image=el('#current')
  image.alt=selected.title+'的界面截图'
  image.src=selected.src
  image.classList.toggle('phone',selected.phone)
  buttons[index].scrollIntoView({block:'nearest',inline:'nearest'})
}
function select(value){
  group=value
  Array.from(el('nav').children).forEach((btn,i)=>btn.setAttribute('aria-pressed',i===group))
  el('#chapters').replaceChildren()
  library[group].items.forEach((entry,i)=>add(el('#chapters'),entry.title,()=>show(i),i))
  show(0)
}
library.forEach((entry,i)=>add(el('nav'),entry.label,()=>select(i)))
el('#prev').onclick=()=>show(index-1)
el('#next').onclick=()=>show(index+1)
const dialog=el('dialog')
el('#view').onclick=el('#zoom').onclick=()=>{
  el('dialog img').src=el('#current').src
  el('dialog img').alt=el('#current').alt
  dialog.showModal()
  dialog.scrollTo(0,0)
}
el('#close').onclick=el('dialog img').onclick=()=>dialog.close()
document.addEventListener('keydown',event=>{
  if(dialog.open||event.altKey||event.ctrlKey||event.metaKey)return
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    event.preventDefault()
    show(index+(event.key==='ArrowRight'?1:-1))
    if(document.activeElement.closest('#chapters'))el('#chapters').children[index].focus()
  }
})
select(0)
</script>
</body>
</html>`
mkdirSync(folder, { recursive: true })
writeFileSync(join(folder, 'preview.html'), output, 'utf8')
console.log(
  'Offline preview ready with ' +
    entries.flatMap((g) => g.items).length +
    ' actual app screenshots.'
)
