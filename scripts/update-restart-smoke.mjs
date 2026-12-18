import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

// The launcher must really exit. Keeping the test runner alive as the parent
// would hide Windows terminating the updater along with the old application.
if (process.platform !== 'win32') process.exit(0)
const childMode = process.argv[2] === '--launcher'
const parent = resolve('test-results')
mkdirSync(parent, { recursive: true })
const root = childMode ? process.argv[3] : mkdtempSync(join(parent, 'update-restart-'))
const app = join(root, '工作台 Application')
const payload = join(root, 'payload-source')
const archive = join(root, 'Update.zip')
const executable = 'Test Workbench.cmd'
const marker = join(app, 'started.txt')
const ps = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass']
if (childMode) {
  const helper = spawn('powershell.exe', [...ps, '-WindowStyle', 'Hidden', '-File',
    resolve('resources/apply-update.ps1'), '-TargetPid', String(process.pid),
    '-ArchivePath', archive, '-InstallDirectory', app, '-ExecutableName', executable
  ], { stdio: 'ignore', windowsHide: true })
  helper.unref()
  for (let i = 0; i < 200 && !existsSync(join(root, 'prepared.json')); i++) await delay(100)
  assert.ok(existsSync(join(root, 'prepared.json')))
  assert.equal(readFileSync(join(app, 'resources/app.asar'), 'utf8'), 'previous')
  process.exit(0)
}

for (const dir of [app, payload]) mkdirSync(join(dir, 'resources'), { recursive: true })
writeFileSync(join(app, 'resources/app.asar'), 'previous')
writeFileSync(join(payload, 'resources/app.asar'), 'new')
writeFileSync(join(payload, executable), '@echo off\r\necho started>"%~dp0started.txt"\r\n')
const env = { ...process.env, WORKBENCH_DATA_DIR: join(root, 'profile') }
const zip = spawnSync('powershell.exe', [...ps, '-Command',
  'Compress-Archive -Path payload-source\\* -DestinationPath Update.zip'
], { cwd: root, env, windowsHide: true })
assert.equal(zip.status, 0, zip.stderr?.toString())
const launcher = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--launcher', root],
  { env, windowsHide: true, stdio: 'inherit' })
assert.equal(launcher.status, 0)
for (let i = 0; i < 150 && !existsSync(marker); i++) await delay(100)
assert.ok(existsSync(marker), 'The updated application did not restart after its parent exited')
assert.equal(readFileSync(join(app, 'resources/app.asar'), 'utf8'), 'new')
assert.equal(readFileSync(join(root, 'previous/resources/app.asar'), 'utf8'), 'previous')
console.log('Windows update survived launcher exit, replaced the files and restarted.')
