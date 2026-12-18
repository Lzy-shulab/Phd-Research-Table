import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { motionPreferences, type MotionPreference } from '../../shared/interface'
import { DomainError } from '../../domain/errors'

// Motion is a device preference. A database move or cloud sync must not
// transfer a user's OS override to another computer.
const schema = z.enum(motionPreferences)
export class DeviceMotion {
  private readonly file: string
  private preference: MotionPreference = 'system'
  private queue: Promise<void> = Promise.resolve()

  constructor(profile: string) {
    this.file = join(profile, 'motion-preference.json')
    if (!existsSync(this.file)) return
    try {
      const stored = JSON.parse(readFileSync(this.file, 'utf8')) as { motion?: unknown }
      this.preference = schema.safeParse(stored.motion).data ?? 'system'
    } catch { /* A missing or unreadable preference falls back to the OS. */ }
  }

  get current() { return this.preference }

  set(input: unknown, notify: (value: MotionPreference) => void) {
    const motion = schema.parse(input)
    const save = this.queue.then(async () => {
      if (motion === this.preference) return
      try { await writeFile(this.file, JSON.stringify({ motion }), 'utf8') }
      catch { throw new DomainError('UNAVAILABLE', '动效设置未能保存，请重试。') }
      this.preference = motion
      notify(motion)
    })
    this.queue = save.catch(() => {})
    return save
  }
}
