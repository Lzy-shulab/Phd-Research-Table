import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DeviceMotion } from '../src/main/interface/motion'
import { resolveMotion } from '../src/shared/interface'

describe('device motion preference', () => {
  it('uses system by default and respects explicit choices in either direction', () => {
    expect(resolveMotion('system', true)).toBe('reduced')
    expect(resolveMotion('system', false)).toBe('full')
    expect(resolveMotion('full', true)).toBe('full')
    expect(resolveMotion('reduced', false)).toBe('reduced')
  })
  it('remembers rapid changes in order on the device, independently of workspace data', async () => {
    const profile = mkdtempSync(join(tmpdir(), 'workbench-motion-'))
    const device = new DeviceMotion(profile)
    expect(device.current).toBe('system')
    const changes: string[] = []
    await Promise.all(['reduced', 'full', 'full'].map(value => device.set(value, v => changes.push(v))))
    expect(changes).toEqual(['reduced', 'full'])
    expect(new DeviceMotion(profile).current).toBe('full')
    expect(() => device.set('bad value', () => {})).toThrow()
    expect(new DeviceMotion(profile).current).toBe('full')
  })
})
