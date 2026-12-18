import type { Paper } from '../../shared/types'

// Preserve a user's selection across sorting and view changes. On a fresh
// visit, put the most recently read unfinished article back on the desk.
export function initialPaperIndex(
  papers: Pick<Paper, 'id' | 'lastReadAt' | 'readingStatus'>[],
  selected?: string
) {
  const saved = selected && papers.findIndex((item) => item.id === selected)
  if (typeof saved === 'number' && saved >= 0) return saved
  if (selected) return 0
  let recent = ''
  let resume = -1
  for (const [index, paper] of papers.entries()) {
    if (paper.readingStatus === 'reading' && paper.lastReadAt && paper.lastReadAt > recent) {
      recent = paper.lastReadAt
      resume = index
    }
  }
  // Start with the first three spines visible, without wrapping the ends.
  return resume >= 0 ? resume : papers.length > 2 ? 1 : 0
}

// A shelf has ends. Rubber-band the pointer beyond them, never the selected
// index. Dimensions are measured in card widths, including on window resize.
export const shelfPitch = 0.95

export function shelfIndex(value: number, count: number) {
  return Math.min(count - 1, Math.max(0, Math.round(value)))
}

export function shelfTravel(value: number, count: number) {
  const edge = Math.max(0, Math.min(count - 1, value))
  const pull = value - edge
  return edge + Math.sign(pull) * 0.24 * (1 - Math.exp(-Math.abs(pull) * 2.7))
}

// The extra neighbour enters before the one under the pointer leaves.
// A library of hundreds of articles mounts the same seven elements.
export function shelfWindow(index: number, count: number) {
  const start = Math.max(index - 3, 0)
  return Array.from({ length: Math.min(count, index + 4) - start }, (_, i) => start + i)
}

export function shelfPose(distance: number) {
  const depth = Math.abs(distance)
  if (depth < 0.0001) return { transform: 'none', opacity: 1, z: 100 }
  const side = Math.sign(distance)
  const near = Math.min(1, depth)
  const far = Math.max(0, depth - 1)
  const ease = near * near * (3 - 2 * near)
  const offset = side * (near * shelfPitch + far * 0.69)
  const scale = 1 - ease * 0.163 - far * 0.118
  const tilt = side * (near * 21 + far * 6)
  const lift = 3 * ease + 1.6 * far
  return {
    transform: `translate3d(${offset * 100}%,${lift}%,0) perspective(1120px) rotateY(${-tilt}deg) rotateZ(${side * (ease * 2.1 + far)}deg) scale(${scale})`,
    opacity: Math.max(0, 1 - ease * 0.065 - Math.min(far, 1) * 0.55 - Math.max(0, far - 1) * 0.85),
    z: Math.round(100 - depth * 20)
  }
}

const bindings = ['tide', 'clay', 'indigo', 'fern', 'berry', 'pacific'] as const

export function bindingFor(index: number) {
  return bindings[Math.max(0, index) % bindings.length]!
}
