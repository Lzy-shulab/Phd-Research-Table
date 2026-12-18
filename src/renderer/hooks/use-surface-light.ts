import { useEffect } from 'react'
import { useReducedMotion } from './use-reduced-motion'

// Only one clipped pair of reflections exists in the window. Its gradients
// are fixed textures. Moving the light doesn't repaint every card or render
// React again on each mouse event.
const surfaces = [
  '.quick-capture',
  '.task-row',
  '.plan-note',
  '.paper-card',
  '.submission-card',
  '.publication-book',
  '.report-goals',
  '.report-panel',
  '.codex-composer',
  '.appearance-card',
  '.storage-list',
  '.dock',
  '.countdown-item'
].join(',')
const staticAreas =
  '[inert], .reader-dialog, .pdf-cover, .dragging, .capture-more-controls, .date-picker'

export function useSurfaceLight() {
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return
    const still = matchMedia(
      '(forced-colors: active), (prefers-contrast: more), (prefers-reduced-transparency: reduce)'
    )
    const layer = document.createElement('span')
    layer.className = 'surface-light'
    layer.setAttribute('aria-hidden', 'true')
    const glow = document.createElement('i')
    const rim = document.createElement('span')
    const glint = document.createElement('i')
    rim.append(glint)
    layer.append(glow, rim)
    let frame = 0
    let hideTimer: number | undefined
    let target: HTMLElement | null = null
    let x = 0,
      y = 0

    function clear() {
      cancelAnimationFrame(frame)
      frame = 0
      target = null
      window.clearTimeout(hideTimer)
      layer.remove()
      layer.removeAttribute('data-lit')
    }
    function paint() {
      frame = 0
      if (!target?.isConnected) {
        if (layer.hasAttribute('data-lit')) {
          layer.removeAttribute('data-lit')
          hideTimer = window.setTimeout(clear, 150)
        }
        return
      }
      const rect = target.getBoundingClientRect()
      const transform = `translate3d(${x - rect.left}px, ${y - rect.top}px, 0)`
      if (target !== layer.parentElement) target.append(layer)
      glow.style.transform = glint.style.transform = transform
      layer.dataset.lit = ''
    }
    function move(event: PointerEvent) {
      const node = event.target
      if (
        event.pointerType !== 'mouse' ||
        event.buttons ||
        still.matches ||
        !(node instanceof Element)
      ) {
        if (layer.isConnected || frame) clear()
        return
      }
      target = node.closest<HTMLElement>(surfaces)
      if (target && node.closest(staticAreas)) target = null
      if (!target && !layer.isConnected && !frame) return
      if (target) window.clearTimeout(hideTimer)
      x = event.clientX
      y = event.clientY
      if (!frame) frame = requestAnimationFrame(paint)
    }

    const events = new AbortController()
    const options = { signal: events.signal, passive: true, capture: true }
    window.addEventListener('pointermove', move, options)
    window.addEventListener('scroll', clear, options)
    window.addEventListener('blur', clear, options)
    window.addEventListener('resize', clear, options)
    window.addEventListener('keydown', clear, options)
    document.documentElement.addEventListener('pointerleave', clear, { signal: events.signal })
    still.addEventListener('change', clear, options)
    return () => {
      events.abort()
      clear()
    }
  }, [reduced])
}
