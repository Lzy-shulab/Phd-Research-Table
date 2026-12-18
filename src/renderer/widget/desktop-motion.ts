import { motionPolicy } from '../lib/motion-preference'

export const reducedDesktopMotion = () => motionPolicy.matches

const easeOut = 'cubic-bezier(.2,.82,.25,1)'
const frameMotions = new WeakMap<Element, Animation>()
const rowMotions = new WeakMap<Element, Animation>()

// Picking a different shortcut while the old one is folding is a new intent.
// The old animation must not hide the new native window on completion.
export function cancelDesktopExit(frame: Element) {
  const animation = frameMotions.get(frame)
  if (animation?.id !== 'hide-panel') return
  animation.cancel()
  frameMotions.delete(frame)
}

export function showDesktopFrame(frame: Element) {
  frameMotions.get(frame)?.cancel()
  if (reducedDesktopMotion()) return
  const animation = frame.animate([
    { opacity: .2, transform: 'translateX(24px) scale(.964)' },
    { opacity: 1, transform: 'none' }
  ], { id: 'show-panel', duration: 275, easing: easeOut })
  frameMotions.set(frame, animation)
  animation.onfinish = () => frameMotions.delete(frame)
}

export function hideDesktopFrame(frame?: Element | null) {
  if (!frame || reducedDesktopMotion()) { void window.workbench.hideWidget(); return }
  const existing = frameMotions.get(frame)
  if (existing?.id === 'hide-panel') return
  const style = getComputedStyle(frame)
  const current = { opacity: style.opacity, transform: style.transform }
  existing?.cancel()
  const animation = frame.animate([current, { opacity: 0, transform: 'translateX(10px) scale(.99)' }],
    { id: 'hide-panel', duration: 145, easing: 'cubic-bezier(.4,0,.8,.75)', fill: 'forwards' })
  frameMotions.set(frame, animation)
  animation.onfinish = () => {
    if (frameMotions.get(frame) !== animation) return
    void window.workbench.hideWidget().finally(() => {
      animation.cancel()
      if (frameMotions.get(frame) === animation) frameMotions.delete(frame)
    })
  }
}

export function captureDesktopPositions(rows: Iterable<HTMLElement>) {
  const positions = new Map<HTMLElement, number>()
  if (reducedDesktopMotion()) return positions
  for (const row of rows) {
    if (!row.getClientRects().length) continue
    const dy = rowMotions.has(row) ? new DOMMatrixReadOnly(getComputedStyle(row).transform).f : 0
    positions.set(row, row.offsetTop + dy)
  }
  return positions
}

export function animateDesktopReorder(positions: Map<HTMLElement, number>, updatePointer?: () => void) {
  // Read final geometry before changing any transforms. Only the pointer
  // hit test needs a frame callback, shared by all of the moving rail slots.
  const reduce = reducedDesktopMotion()
  const rows = [...positions].map(([row, previous]) => ({
    row, y: !reduce && row.getClientRects().length ? previous - row.offsetTop : 0
  }))
  const animations: Animation[] = []
  for (const { row, y } of rows) {
    rowMotions.get(row)?.cancel()
    rowMotions.delete(row)
    if (!y) continue
    const animation = row.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }],
      { duration: 210, easing: easeOut })
    animations.push(animation)
    rowMotions.set(row, animation)
    animation.onfinish = () => rowMotions.delete(row)
  }
  let frame = 0
  function tick() {
    updatePointer?.()
    if (animations.some(animation => animation.playState === 'running')) frame = requestAnimationFrame(tick)
  }
  if (updatePointer) tick()
  return () => {
    cancelAnimationFrame(frame)
    for (const animation of animations) animation.cancel()
    for (const { row } of rows) rowMotions.delete(row)
  }
}
