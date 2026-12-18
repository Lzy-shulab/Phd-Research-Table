// Sorting and filtering are external to the deck. Positions here are in cards,
// so a drag and its spring keep their meaning when the window is resized.
export const indexFor = (position: number, count: number) =>
  ((Math.round(position) % count) + count) % count

export function fanRadius(count: number) {
  return count > 1 ? 1 : 0
}

export function distanceToCard(index: number, position: number, count: number) {
  const delta = index - position
  return count < 3 ? delta : delta - Math.round(delta / count) * count
}

// Keep a buffer at each edge so the arc can move without remounting its
// three principal covers. Each paper has at most one interactive instance.
export function nearbyCards(position: number, count: number) {
  const reach = fanRadius(count) + 1
  const start = -Math.min(reach, Math.floor(count / 2))
  return Array.from({ length: Math.min(count, reach * 2 + 1) }, (_, i) =>
    indexFor(position + start + i, count)
  )
}

export const fanAngle = 20
export const fanPivot = 4.105
export const fanPitch = fanPivot * Math.sin((fanAngle * Math.PI) / 180)

export function cardPose(index: number, position: number, count: number, spread = 1) {
  const d = distanceToCard(index, position, count)
  const depth = Math.abs(d)
  // Taper the fourth poster at the edge. In a trio the hidden side has
  // to be fully transparent before the same paper enters from the other end.
  const fade = Math.max(0, Math.min(1, (depth - 1) / (count === 3 ? 0.5 : 0.85)))
  // Equal 3:4 posters orbit a single point below the stage. At rest the
  // immediate neighbour is 1.40 widths across and .248 widths lower.
  const angle = d * fanAngle * spread
  const arc = (angle * Math.PI) / 180
  const offset = count === 2 ? (position - 0.5) * 1.08 * spread : 0
  const x = fanPivot * Math.sin(arc) + offset
  const y = fanPivot * (1 - Math.cos(arc)) * 0.75
  const overlap = 1 - spread
  const scale = 1 - 0.48 * overlap
  const tilt = angle + overlap * (index % 2 ? -10 : 9)
  return {
    transform: `translate3d(${x * 100}%,${(y + 0.065 * overlap) * 100}%,0) rotate(${tilt}deg) scale(${scale})`,
    opacity: 1 - fade * fade * (3 - 2 * fade),
    z: Math.round(100 - depth * 20)
  }
}

export function releasePosition(position: number, velocity: number) {
  const throwDistance = Math.max(-1.15, Math.min(1.15, velocity * 110))
  return Math.round(position + throwDistance)
}
