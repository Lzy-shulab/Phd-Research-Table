// Project the pointer onto a spherical face. Preserve the direction far from
// the toy, without snapping between diagonals or chasing the animated eyes.
export function gazeAt(dx: number, dy: number, diameter: number) {
  const length = Math.hypot(dx, dy, Math.max(24, diameter * 0.78))
  return { x: dx / length, y: dy / length }
}

export function followPointer(node: HTMLElement, local = false) {
  const events = new AbortController()
  const opts = { signal: events.signal, capture: true, passive: true }
  const anchor = node.closest('button') ?? node
  const dialog = anchor.closest('[role="dialog"],dialog')
  let frame = 0,
    touchTimer = 0,
    x = 0,
    y = 0
  function look(horizontal: number, vertical: number) {
    node.style.setProperty('--gaze-x', horizontal.toFixed(3))
    node.style.setProperty('--gaze-y', vertical.toFixed(3))
  }
  function rest() {
    cancelAnimationFrame(frame)
    window.clearTimeout(touchTimer)
    frame = 0
    look(0, 0)
  }
  function project() {
    frame = 0
    const rect = anchor.getBoundingClientRect()
    if (!rect.height || document.hidden || anchor.closest('[inert]')) return rest()
    const direction = gazeAt(x - rect.x - rect.width / 2, y - rect.y - rect.height / 2, rect.height)
    look(direction.x, direction.y)
  }
  function follow(event: PointerEvent) {
    if (!event.isPrimary || (event.pointerType === 'touch' && event.type !== 'pointerdown')) return
    const target = event.target as Element | null
    if (target?.closest?.('[role="dialog"],dialog') !== dialog) return rest()
    x = event.clientX
    y = event.clientY
    window.clearTimeout(touchTimer)
    if (event.pointerType === 'touch') touchTimer = window.setTimeout(rest, 840)
    if (!frame) frame = requestAnimationFrame(project)
  }
  if (local) {
    anchor.addEventListener('pointermove', follow, opts)
    anchor.addEventListener('pointerleave', rest, opts)
  } else {
    window.addEventListener('pointermove', follow, opts)
    window.addEventListener('pointerdown', follow, opts)
  }
  window.addEventListener('blur', rest, opts)
  document.addEventListener('visibilitychange', rest, opts)
  document.documentElement.addEventListener(
    'pointerleave',
    (e) => {
      if (e.pointerType !== 'touch') rest()
    },
    { signal: events.signal }
  )
  return () => {
    events.abort()
    rest()
  }
}
