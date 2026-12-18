// Generate an offline design preview from isolated captures. The live section
// imports the same companion, progress dial and light effect as the renderer.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const [planner, board, widget, phone, paired] = process.argv.slice(2)
if (!paired) throw Error('Pass the prism, pinboard, widget, mobile and paired screenshot folders')
const target = resolve(process.env.PRISM_PREVIEW_DIR || 'docs/workbench-ui/v0.10.0')
const shot = (folder, name) =>
  'data:image/png;base64,' + readFileSync(resolve(folder, name + '.png')).toString('base64')
const captures = {
  today: [shot(planner, 'today-light'), shot(planner, 'today-dark')],
  board: [shot(board, 'board-light'), shot(board, 'board-dark')],
  desk: [shot(widget, 'checkin'), shot(widget, 'dark-checkin')],
  tasks: [shot(widget, 'tasks'), shot(widget, 'dark-tasks')],
  schedule: [shot(phone, 'tasks-393'), shot(phone, 'tasks-dark')],
  attendance: [shot(phone, 'attendance-light'), shot(phone, 'attendance-dark')],
  paper: [shot(paired, 'journal-desktop'), shot(paired, 'journal-desktop-dark')],
  timeline: [shot(phone, 'timeline'), shot(phone, 'timeline-dark')]
}
const output = await build({
  bundle: true,
  write: false,
  minify: true,
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.hot': 'undefined' },
  outdir: target,
  stdin: {
    resolveDir: process.cwd(),
    loader: 'tsx',
    contents: `
import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {DeskCompanion} from './src/renderer/components/art/DeskCompanion'
import {HaloGauge} from './src/interface/HaloGauge'
import './src/interface/control-light'
import './src/renderer/styles/companion.css'
const sections=[
 ['今日计划','today'],['项目卡片','board'],['桌面便签','desk','tasks'],['手机日程','schedule','attendance'],['论文投稿','paper','timeline']
]
function App(){
  const [dark,setDark]=useState(true)
  const [page,setPage]=useState(0)
  const [done,setDone]=useState(2)
  const [zoom,setZoom]=useState('')
  const group=sections[page]
  function toggle(){document.documentElement.style.colorScheme=dark?'light':'dark';setDark(!dark)}
  return <main>
    <header>
      <div><span className="edition">PhD &nbsp; / &nbsp; 0.10.0</span><h1>科研工作台 <span>与科研便签</span></h1></div>
      <button onClick={toggle} className="mode">{dark?'切换到日间':'切换到夜间'}</button>
    </header>
    <section className="testbed">
      <div className="intro"><h2>和小研打个招呼</h2><p>移动鼠标，看看它的眼睛。<br/>也可以点一下，或把它轻轻拉向一边。</p></div>
      <DeskCompanion section="planner" done={done} total={6}/>
      <div className="progress">
        <HaloGauge value={100*done/6} label={Math.round(100*done/6)+'%'} check/>
        <div><p aria-live="polite">已完成 <strong>{done}</strong> / 6</p>
        <button onClick={()=>setDone(n=>n===6?0:n+1)}>{done===6?'重新体验':'完成一项'}</button></div>
      </div>
    </section>
    <nav aria-label="实机界面">{sections.map(([name],index)=><button key={name} aria-pressed={index===page} onClick={()=>setPage(index)}>{name}</button>)}</nav>
    <div className="gallery" data-group={group[1]} key={group[1]}>
      {group.slice(1).map(key=><button className="shot" key={key} onClick={()=>setZoom(key)} aria-label={'放大'+group[0]}>
        <img src={window.previews[key][Number(dark)]} alt={group[0]}/>
      </button>)}
    </div>
    <footer>点画面可放大查看。预览仅使用示例数据，进度不会写入工作台。</footer>
    {zoom && <dialog ref={d=>{if(d&&!d.open)d.showModal()}} onClose={()=>setZoom('')} onClick={()=>setZoom('')}>
      <button className="exit" onClick={()=>setZoom('')}>关闭</button>
      <img src={window.previews[zoom][Number(dark)]} alt={group[0]}/>
    </dialog>}
  </main>
}
createRoot(document.getElementById('root')).render(<App/>)
`
  }
})
const file = (ext) => output.outputFiles.find((f) => f.path.endsWith(ext)).text
const css = `
:root {
  color-scheme:dark; --accent:light-dark(#006e6d,#88c7ff);--success:light-dark(#087a45,#75f9bd);
  --muted:light-dark(#565c6c,#a6aab6); --text-primary:light-dark(#141720,#f2f3fb);--text:var(--text-primary);
  --surface-solid:light-dark(#fff,#000);--frost-plane:var(--prism-plane);--font-small:13px;--font-ui:"Segoe UI","Microsoft YaHei UI",sans-serif;
  --frost-overlay:light-dark(#f2f4fa,#1a1a1d);--lens-edge:var(--prism-rim);--focus-color:var(--accent)
}
*{box-sizing:border-box}
body{margin:0;background:var(--surface-solid);color:var(--text-primary);font:500 14px/1.6 var(--font-ui)}
main{width:min(1240px,94%);margin:auto;padding:29px 0}
header,nav,.progress{display:flex;align-items:center;gap:16px}
header{justify-content:space-between}
h1,h2,p{margin:0}
h1{font-size:clamp(22px,3.7vw,34px);font-weight:680;letter-spacing:-.04em}
h1 span,h2{font-weight:500}
h2{font-size:21px;margin-bottom:7px}
h1 span,p,footer{color:var(--muted)}
.edition{font-size:12px;letter-spacing:.08em;font-weight:650;color:var(--accent)}
button{color:inherit;cursor:pointer;min-height:41px;white-space:nowrap;padding:0 17px;font:inherit;font-weight:600;background:var(--prism-silk),var(--prism-fill);border-radius:24px;box-shadow:var(--prism-key);border:none}
button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.testbed{display:grid;grid-template-columns:1fr minmax(240px,38%) 1fr;align-items:center;min-height:225px;margin:26px 0 16px;padding:25px 4%;border-radius:29px;background:var(--prism-plane),light-dark(#f8f9fc,#101013);box-shadow:var(--prism-shadow)}
.testbed .companion-slot{--pal-h:139px;height:155px}
.testbed .companion-slot .pal-voice{top:42%;left:calc(50% + 91px);translate:0 -50%;transform:none;max-width:100%;white-space:nowrap}
.testbed .companion-slot .pal-reply{border-radius:20px}
.testbed .companion-slot .pal-button{min-height:0}
.testbed .companion-slot .pal-progress{top:100%}
.progress{justify-self:end;gap:21px}
.progress svg{width:99px}
.progress strong{font-size:22px;color:var(--text-primary)}
.progress button{margin-top:7px}
nav{padding:6px;border-radius:30px;background:var(--prism-well);box-shadow:var(--prism-inset);gap:4px;width:fit-content;max-width:100%;overflow:auto;margin:23px auto}
nav button{background:none;box-shadow:none;color:var(--muted);border-radius:24px}
nav button[aria-pressed=true]{background:var(--prism-selected);box-shadow:var(--prism-key),0 0 8px -3px #a295fa88;color:var(--text-primary)}
.gallery{display:flex;gap:22px;align-items:flex-start;justify-content:center;margin-top:24px}
.gallery .shot{display:block;padding:0;border-radius:20px;overflow:hidden;min-width:0;background:none;box-shadow:var(--prism-shadow)}
.gallery img{display:block;max-height:790px;width:100%;height:auto;object-fit:contain}
[data-group=paper] .shot:last-child{width:24%;flex:none}
footer{font-size:12px;text-align:center;padding:22px}
dialog{padding:0;border:0;background:transparent;max-width:96vw;max-height:96vh}
dialog::backdrop{background:#000c;backdrop-filter:blur(14px)}
dialog img{display:block;max-width:unset;cursor:zoom-out}
.exit{position:fixed;right:15px;top:15px;background:var(--surface-solid)}
@media(max-width:1050px) {
 .testbed .companion-slot .pal-voice{top:86%;left:50%;translate:-50% 0}
 .testbed .companion-slot:has(.pal-reply) .pal-progress{opacity:0}
}
@media(max-width:860px){
 .testbed{grid-template-columns:1fr 1fr;padding:20px 5%}
 .testbed .companion-slot{grid-column:1/-1;grid-row:1;margin-bottom:42px}
 .progress svg{width:72px}
 nav button{font-size:13px;padding-inline:10px}
}
@media(max-width:560px){
 .testbed{display:flex;flex-direction:column;padding:22px 12px}
 .testbed .companion-slot{width:100%;--pal-h:120px;height:126px;order:-1;margin-bottom:34px}
 .testbed .companion-slot .pal-voice{top:90%}
 .intro{text-align:center}
 .progress{margin-top:14px}
 .intro p{font-size:13px}
 .mode{min-height:36px;font-size:12px;padding-inline:10px}
 .gallery{flex-direction:column;align-items:center}
 [data-group=paper] .shot:last-child{width:100%}
 .gallery img{max-height:none}
}
`
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>科研工作台 · 光与磨砂玻璃</title><style>${file('.css')}${css}</style></head><body><div id="root"></div><script>window.workbench={};window.previews=${JSON.stringify(captures)};</script><script>${file('.js').replaceAll('</script', '<\\/script')}</script></body></html>`
mkdirSync(target, { recursive: true })
writeFileSync(resolve(target, 'preview.html'), html)
console.log('Offline preview:', target)
