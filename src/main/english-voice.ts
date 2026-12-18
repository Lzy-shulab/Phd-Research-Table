import { app } from 'electron'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { DomainError } from '../domain/errors'

const speak = promisify(execFile)
const clips = new Map<string, Promise<string>>()

export async function englishAudio(text: string) {
  const existing = clips.get(text)
  if (existing) return existing
  const tool = app.isPackaged
    ? join(process.resourcesPath, 'english-voice.ps1')
    : join(app.getAppPath(), 'resources', 'english-voice.ps1')
  const shell = join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe'
  )
  const request = speak(
    shell,
    [
      '-NoProfile',
      '-NonInteractive',
      '-WindowStyle',
      'Hidden',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      tool,
      Buffer.from(text, 'utf8').toString('base64')
    ],
    { windowsHide: true, timeout: 14000, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' }
  )
    .then(({ stdout }) => {
      if (!stdout.trim()) throw new Error('No speech audio.')
      return stdout.trim()
    })
    .catch(() => {
      clips.delete(text)
      throw new DomainError('UNAVAILABLE', '未找到可用的英语语音，请在 Windows 中安装英语语音包。')
    })
  if (clips.size >= 24) clips.delete(clips.keys().next().value!)
  clips.set(text, request)
  return request
}
