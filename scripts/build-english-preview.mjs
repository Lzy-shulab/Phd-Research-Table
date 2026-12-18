// Standalone, local-only demo using the real word bank and study UI.
// Nothing from the user's workspace, Capacitor preferences or sync service is included.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const workspace = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(workspace, process.env.ENGLISH_PREVIEW_DIR ?? 'docs/mobile-ui/v0.5.0')
const output = await build({
  write: false,
  absWorkingDir: workspace,
  platform: 'browser',
  target: 'es2022',
  minify: true,
  bundle: true,
  jsx: 'automatic',
  format: 'iife',
  outdir: target,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'local-materials',
      setup(b) {
        b.onResolve({ filter: /\?raw$/ }, (args) => ({
          path: resolve(args.resolveDir, args.path.slice(0, -4)),
          namespace: 'raw'
        }))
        b.onLoad({ filter: /.*/, namespace: 'raw' }, (args) => ({
          contents: readFileSync(args.path, 'utf8'),
          loader: 'text'
        }))
      }
    }
  ],
  stdin: {
    loader: 'tsx',
    resolveDir: workspace,
    contents: `
    import {createRoot} from 'react-dom/client'
    import {useState} from 'react'
    import Classroom from './src/english/Classroom'
    import {localDay} from './src/shared/arxiv'
    function Preview(){
      const [open,setOpen]=useState(true)
      const [data,save]=useState(null)
      return open?<Classroom day={localDay()} data={data} save={async next=>save(next)} close={()=>setOpen(false)}/>:
        <button id="open" onClick={()=>setOpen(true)}>返回英语学习</button>
    }
    createRoot(document.getElementById('app')).render(<Preview/>)
  `
  }
})
const bundle = (ext) => output.outputFiles.find((file) => file.path.endsWith(ext)).text
const font = readFileSync(
  resolve(
    workspace,
    'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'
  )
).toString('base64')
const fontLicense = readFileSync(
  resolve(workspace, 'node_modules/@fontsource-variable/manrope/LICENSE'),
  'utf8'
)
const frame = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  @font-face{font-family:'Manrope Variable';font-weight:200 800;src:url('data:font/woff2;base64,${font}') format('woff2')}
  html,body,#app{margin:0;width:100%;height:100%}
  #app{display:grid;place-items:center}
  #open{font:600 17px 'Microsoft YaHei UI',sans-serif;cursor:pointer;padding:16px 24px;background:#0b6864;color:white;border:0;border-radius:16px}
  ${bundle('.css')}
  dialog.en-room[data-format]{height:100%!important;width:100%!important;border:0;border-radius:0}
  dialog.en-room::backdrop{background:transparent;backdrop-filter:none}
  button{-webkit-tap-highlight-color:transparent}
</style><body><div id="app"></div><script>${bundle('.js').replaceAll('</script', '<\\/script')}</script></body></html>`
const html = `<!doctype html>
<html lang="zh-CN" data-theme="day" data-width="desktop">
<head>
  <!-- Manrope · ${fontLicense.replaceAll('--', '–')} -->
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>六级词汇 · 交互试学</title>
  <style>
    :root{--base:#edf3ef;--ink:#16333d;--muted:#486166;--edge:#ffffffbd;--tab:#ffffffed;--tint:#c6e5e9;--warm:#f6e2cb}
    [data-theme=dark]{color-scheme:dark;--base:#0b1420;--ink:#ebf5ff;--muted:#bad6e4;--edge:#b9d6f22d;--tab:#324657;--tint:#1c4059;--warm:#442e2f}
    *{box-sizing:border-box}
    body{margin:0;font:15px/1.5 "PingFang SC","Microsoft YaHei UI",sans-serif;color:var(--ink);
      min-height:100vh;background:radial-gradient(ellipse 58% 76% at 8% 0,var(--tint),transparent),radial-gradient(ellipse 65% 80% at 95% 0,var(--warm),transparent),var(--base)}
    main{width:min(940px,96%);padding:clamp(10px,3.2vh,35px) 0 14px;margin:auto}
    header,nav,nav div{display:flex;align-items:center}
    header{justify-content:space-between;gap:16px;flex-wrap:wrap;margin:0 3px 16px}
    h1{font-size:21px;margin:0 0 3px}
    p{color:var(--muted);font-size:13px;margin:0}
    nav{gap:12px}
    nav div{background:#71879721;border-radius:15px;padding:4px}
    button{color:inherit;background:none;font:inherit;font-size:14px;font-weight:600;border:0;min-height:38px;padding:0 15px;cursor:pointer}
    button[aria-pressed=true]{background:var(--tab);box-shadow:0 3px 6px #14303914;border-radius:11px}
    iframe{border:1px solid var(--edge);border-radius:28px;display:block;box-shadow:0 25px 68px -22px #0a2c4666;margin:auto;
      background:var(--base);width:min(900px,100%);height:min(800px,calc(100dvh - 130px));min-height:475px}
    [data-width=mobile] iframe{width:min(393px,100%);height:min(852px,calc(100dvh - 130px));border-radius:31px}
    @media(max-width:690px){
      main{width:100%;padding:0}
      header{padding:10px 13px;margin:0;gap:8px;flex-wrap:nowrap}
      h1{font-size:15px}p{font-size:11px}nav div:first-child{display:none}
      button{font-size:12px;padding:0 10px;min-height:34px}
      :root[data-width] iframe{width:100%;height:calc(100dvh - 65px);border-radius:0;min-height:400px}
    }
  </style>
</head>
<body><main>
  <header><div><h1>六级词汇 · 试学</h1><p>记录仅在当前预览中有效，关闭后清空。</p></div>
    <nav aria-label="试学外观">
      <div><button data-width="desktop" aria-pressed="true">电脑</button><button data-width="mobile" aria-pressed="false">手机</button></div>
      <div><button data-theme="day" aria-pressed="true">日间</button><button data-theme="dark" aria-pressed="false">夜间</button></div>
    </nav>
  </header>
  <iframe title="六级词汇学习" id="study"></iframe>
</main><script>
const view=document.getElementById('study')
const root=document.documentElement
function theme(){view.contentDocument.documentElement.dataset.theme=root.dataset.theme}
view.addEventListener('load',theme)
view.srcdoc=${JSON.stringify(frame).replaceAll('<', '\\u003c')}
document.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{
  const key=Object.keys(button.dataset)[0]
  root.dataset[key]=button.dataset[key]
  button.parentElement.querySelectorAll('button').forEach(option=>option.setAttribute('aria-pressed',String(button===option)))
  theme()
}))
</script></body></html>`
mkdirSync(target, { recursive: true })
writeFileSync(resolve(target, 'preview.html'), html)
console.log('Offline learning preview written.')
