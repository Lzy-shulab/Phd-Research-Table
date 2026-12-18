import { describe, expect, it } from 'vitest'
import {
  cardPose,
  distanceToCard,
  fanRadius,
  indexFor,
  nearbyCards,
  releasePosition
} from '../src/renderer/lib/publication-fan'

describe('publication hand', () => {
  it('keeps the middle card upright and limits the visible neighbors', () => {
    for (const count of [1, 2, 3, 4, 6, 7, 28]) {
      const current = count - 1
      const indices = nearbyCards(current, count)
      expect(new Set(indices).size).toBe(indices.length)
      expect(indices.length).toBeLessThanOrEqual(5)
      const center = cardPose(current, current, count)
      expect(center.transform).toContain('rotate(0deg) scale(1)')
      expect(center.opacity).toBe(1)
      expect(indices.filter((i) => cardPose(i, current, count).opacity > 0)).toHaveLength(
        Math.min(count, 2 * fanRadius(count) + 1)
      )
      for (const i of indices.filter((i) => i !== current))
        expect(cardPose(i, current, count).z).toBeLessThan(center.z)
    }
  })
  it('keeps only three complete posters at rest and fades both edges in transit', () => {
    expect(cardPose(0, 0, 7, 0).transform).toContain('scale(0.52)')
    for (const count of [3, 4, 7, 28]) {
      expect(cardPose(1, 0, count).transform).toContain('rotate(20deg) scale(1)')
      expect(cardPose(count - 1, 0, count).transform).toContain('rotate(-20deg) scale(1)')
      const entering = cardPose(2, 0.7, count).opacity
      expect(entering).toBeGreaterThan(0)
      expect(entering).toBeLessThan(1)
      expect(entering).toBeCloseTo(cardPose(count - 1, 0.3, count).opacity)
      expect(nearbyCards(0, count).filter((i) => cardPose(i, 0, count).opacity > 0)).toHaveLength(3)
    }
    expect(cardPose(2, 0.5, 3).opacity).toBe(0)
  })
  it('crosses the seam in a single step, without swinging the back card across the face', () => {
    expect(indexFor(-1, 7)).toBe(6)
    expect(distanceToCard(6, 0, 7)).toBe(-1)
    expect(distanceToCard(0, 6, 7)).toBe(1)
    expect(cardPose(3, -0.5, 7).opacity).toBe(0)
    expect(distanceToCard(0, 1, 2)).toBe(-1)
  })
  it('settles a slow motion and follows the direction of a short flick', () => {
    expect(releasePosition(0.23, 0)).toBe(0)
    expect(releasePosition(0.25, 0.004)).toBe(1)
    expect(releasePosition(-0.25, -0.004)).toBe(-1)
    expect(releasePosition(3.2, 1)).toBe(4)
  })
})
