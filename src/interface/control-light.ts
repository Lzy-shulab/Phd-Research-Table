import './prism.css'

// One reflection per window, outside the control tree. In particular, button
// content, native drag regions, grid children and the rail's hit test stay intact.
const controls = 'button, [role="button"], [role="checkbox"], .capture-more summary, [data-glint]'
const excluded = [
  ':disabled',
  '[aria-disabled="true"]',
  '[inert]',
  '.pal-button',
  '.compact-companion',
  '.dragging',
  '.pdf-page',
  '.textLayer',
  '.reader-canvas',
  'dialog:modal',
  '.day-leaf-sheet',
  '.task-body',
  '.manuscript-heading',
  '.manuscript-info',
  '.date-grid',
  '.plan-note-title'
].join(',')

export function installControlLight() {
  const events = new AbortController()
  const opts = { signal: events.signal, passive: true, capture: true }
  const root = document.documentElement
  const still = matchMedia(
    '(forced-colors: active), (prefers-contrast: more), (prefers-reduced-transparency: reduce)'
  )
  const os = matchMedia('(prefers-reduced-motion: reduce)')
  const muted = () =>
    still.matches || (root.dataset.motion ? root.dataset.motion === 'reduced' : os.matches)
  const light = document.createElement('span')
  light.className = 'control-light'
  light.setAttribute('aria-hidden', 'true')
  const flash = document.createElement('i')
  light.append(flash)
  let frame = 0,
    timer = 0,
    x = 0,
    y = 0
  let target: HTMLElement | null = null
  let pulse: Animation | undefined
  function clear() {
    cancelAnimationFrame(frame)
    window.clearTimeout(timer)
    pulse?.cancel()
    frame = 0
    target = null
    light.remove()
  }
  function fade() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    if (!target) return
    target = null
    light.removeAttribute('data-lit')
    timer = window.setTimeout(clear, 180)
  }
  function paint() {
    frame = 0
    if (!target?.isConnected || muted()) return clear()
    const r = target.getBoundingClientRect()
    if (!r.width || !r.height || r.height > 180 || r.width > Math.max(460, innerWidth * 0.65))
      return clear()
    const css = light.style
    const radius = getComputedStyle(target).borderRadius
    css.borderRadius = radius === '0px' ? Math.min(12, r.height / 2) + 'px' : radius
    css.width = r.width + 'px'
    css.height = r.height + 'px'
    css.transform = `translate3d(${r.left}px,${r.top}px,0)`
    css.setProperty('--at-x', x - r.left + 'px')
    css.setProperty('--at-y', y - r.top + 'px')
    if (!light.isConnected) document.body.append(light)
    light.dataset.lit = ''
  }
  function illuminate(e: PointerEvent) {
    const press = e.type === 'pointerdown'
    if (!e.isPrimary || (!press && (e.buttons || e.pointerType === 'touch'))) return
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>(controls) : null
    if (!el || el.closest(excluded) || muted() || (press && e.button !== 0)) return fade()
    if (el !== target) pulse?.cancel()
    window.clearTimeout(timer)
    x = e.clientX
    y = e.clientY
    target = el
    if (!frame) frame = requestAnimationFrame(paint)
    if (press) {
      pulse?.cancel()
      pulse = flash.animate(
        [
          { opacity: 0.75, scale: '.05' },
          { opacity: 0, scale: '1' }
        ],
        {
          duration: 440,
          easing: 'cubic-bezier(.2,.6,.32,1)'
        }
      )
      timer = window.setTimeout(fade, 350)
    }
  }
  window.addEventListener('pointermove', illuminate, opts)
  window.addEventListener('pointerdown', illuminate, opts)
  root.addEventListener(
    'pointerleave',
    (e) => {
      if (e.pointerType !== 'touch') fade()
    },
    { signal: events.signal }
  )
  for (const name of ['scroll', 'blur', 'resize', 'pointercancel', 'keydown', 'pagehide'])
    window.addEventListener(name, clear, opts)
  for (const query of [still, os]) query.addEventListener('change', clear, opts)
  const observer = new MutationObserver(clear)
  observer.observe(root, { attributes: true, attributeFilter: ['data-motion'] })
  return () => {
    events.abort()
    observer.disconnect()
    clear()
  }
}

const teardown = installControlLight()
if (import.meta.hot) import.meta.hot.dispose(teardown)
