// Bundle the live controls with captures of a synthetic profile. No Electron,
// mobile credentials, remote fonts or account connection are part of this file.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const [screens, reports, destination] = process.argv.slice(2)
if (!reports) throw Error('Pass the garden and report-surface screenshot folders')
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const target = resolve(destination || 'docs/workbench-ui/v' + version)
const shot = (folder, name) =>
  'data:image/png;base64,' + readFileSync(resolve(folder, name + '.png')).toString('base64')
const pairs = ['today', 'sky', 'ticket', 'phone', 'phone-sky', 'phone-ticket', 'phone-time']
const photos = Object.fromEntries(
  pairs.map((name) => [name, [shot(screens, name), shot(screens, name + '-night')]])
)
photos.reports = [shot(reports, 'overview'), shot(reports, 'dark')]
const { outputFiles } = await build({
  entryPoints: ['scripts/garden-preview.jsx'],
  bundle: true,
  write: false,
  minify: true,
  target: 'es2022',
  jsx: 'automatic',
  format: 'iife',
  loader: { '.svg': 'dataurl', '.webp': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.hot': 'undefined' },
  outdir: target
})
const source = (ext) => outputFiles.find((file) => file.path.endsWith(ext)).text
const markup = [
  '<!doctype html><html lang="zh-CN" data-theme="light"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>小研的花园 · PhD 科研工作台 ' + version + '</title>',
  '<style>' + source('.css') + '</style></head><body><div id="root"></div>',
  '<script>window.gardenImages=' + JSON.stringify(photos) + '</script>',
  '<script>' + source('.js').replaceAll('</script', '<\\/script') + '</script></body></html>'
]
mkdirSync(target, { recursive: true })
writeFileSync(resolve(target, 'preview.html'), markup.join('\n'))
console.log('Built offline preview', target)
