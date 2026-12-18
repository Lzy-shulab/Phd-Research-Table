import { describe, expect, it } from 'vitest'
import { DialWheel, nearestSlot } from '../src/renderer/widget/dial-input'

describe('desktop shortcut dial', () => {
  it('takes the short route to Home or End even after multiple revolutions', () => {
    expect(nearestSlot(0, 17, 6)).toBe(18)
    expect(nearestSlot(5, -12, 6)).toBe(-13)
    expect(nearestSlot(2, 5.7, 4)).toBe(6)
    expect(nearestSlot(0, 1, 2)).toBe(0)
    expect(nearestSlot(1, 0, 2)).toBe(1)
  })

  it('keeps discrete notches and line-mode scrolls independent of frame rate', () => {
    const wheel = new DialWheel()
    expect([100, 100, -100].map((d, i) => wheel.read(d, 0, i * 16))).toEqual([1, 1, -1])
    expect(wheel.read(-3, 1, 55)).toBe(-1)
  })

  it('preserves every notch at common Windows display scales', () => {
    for (const scale of [1, 1.25, 1.5, 2]) {
      const wheel = new DialWheel()
      expect([0, 14, 28].map(at => wheel.read(110 / scale, 0, at))).toEqual([1, 1, 1])
    }
  })

  it('accumulates fine movement and ignores the decaying tail after a swipe', () => {
    const wheel = new DialWheel()
    const steps = [2, 4, 8, 17, 14, 12, 9, 8, 5, 4, 3, 1].map((d, i) => wheel.read(d, 0, 9 * i))
    expect(steps.slice(0, 3)).toEqual([0, 0, 1])
    expect(steps.slice(3).every(step => step === 0)).toBe(true)
    expect(wheel.read(13, 0, 260)).toBe(1)
  })

  it('travels on sustained input and accepts an immediate reversal', () => {
    const wheel = new DialWheel()
    expect([20, 20, 20, 20, -16].map((d, i) => wheel.read(d, 0, i * 16))).toEqual([1, 0, 0, 1, -1])
    wheel.reset()
    expect(wheel.read(-16, 0, 90)).toBe(-1)
  })
})
