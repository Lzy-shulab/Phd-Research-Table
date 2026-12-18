import { motionPolicy } from '../lib/motion-preference'
import { useLayoutEffect, useRef } from 'react'

// Lay out the marker at its destination once. Animate the inverse displacement
// and size on the compositor, even if another selection is still in flight.
export function useSlidingMarker(selected: string, items = '') {
  const marker = useRef<HTMLSpanElement>(null)
  const sync = useRef<(animate: boolean) => void>(() => {})
  useLayoutEffect(() => {
    const node = marker.current!
    const group = node.parentElement!
    let last: { x: number; y: number; width: number; height: number } | undefined
    let transition: Animation | undefined
    let measured = false
    const reduced = motionPolicy
    const stop = () => {
      transition?.cancel()
      transition = undefined
      delete node.dataset.travel
    }
    const place = (animate: boolean) => {
      // ResizeObserver runs after layout and before the first paint. Wait for
      // that pass so mounting several groups does not force a layout per group.
      if (animate && !measured) return
      measured = true
      const target = group.querySelector<HTMLButtonElement>(
        'button[aria-current="page"], button[aria-current="location"], button[aria-selected="true"], button[aria-pressed="true"]'
      )
      if (!target) {
        stop()
        last = undefined
        node.style.opacity = '0'
        return
      }
      const x = target.offsetLeft,
        y = target.offsetTop
      const width = target.offsetWidth,
        height = target.offsetHeight
      if (
        !width ||
        !height ||
        (last && last.x === x && last.y === y && last.width === width && last.height === height)
      )
        return
      const current =
        last && animate && !reduced.matches
          ? new DOMMatrixReadOnly(getComputedStyle(node).transform)
          : null
      stop()
      const destination = `translate(${x}px, ${y}px)`
      Object.assign(node.style, {
        width: width + 'px',
        height: height + 'px',
        opacity: '1',
        transformOrigin: '0 0',
        transform: destination
      })
      group.dataset.placed = 'true'
      if (current && last) {
        const sx = (current.a * last.width) / width,
          sy = (current.d * last.height) / height
        const dx = x - current.e,
          dy = y - current.f
        const keyframes: Keyframe[] = [
          { transform: `translate(${current.e}px, ${current.f}px) scale(${sx}, ${sy})` }
        ]
        // Widen the travelling surface just a little around its moving centre.
        // Labels and hit regions never move with it.
        if (Math.abs(dy) < 1 && Math.abs(dx) > 20) {
          const bend = Math.min(width * 0.21, Math.abs(dx) * 0.14)
          const middle = current.e + dx * 0.54 - bend / 2
          const stretch = 1 + (sx - 1) * 0.46 + bend / width
          keyframes.push({
            transform: `translate(${middle}px, ${y + height * 0.022}px) scale(${stretch}, .956)`,
            offset: 0.54
          })
        }
        keyframes.push({ transform: destination })
        node.dataset.travel = dx + dy > 0 ? 'forward' : 'back'
        transition = node.animate(keyframes, {
          duration: Math.min(312, 212 + Math.hypot(dx, dy) * 0.32),
          easing: 'cubic-bezier(.25,.76,.26,1)'
        })
        transition.onfinish = () => {
          transition = undefined
          delete node.dataset.travel
        }
      }
      last = { x, y, width, height }
    }
    sync.current = place
    const observer = new ResizeObserver(() => place(false))
    observer.observe(group)
    for (const item of group.querySelectorAll('button')) observer.observe(item)
    reduced.addEventListener('change', stop)
    return () => {
      observer.disconnect()
      reduced.removeEventListener('change', stop)
      stop()
    }
  }, [items])
  useLayoutEffect(() => sync.current(true), [selected, items])
  return marker
}
