import { motionPolicy } from '../lib/motion-preference'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent
} from 'react'
import { animate, useMotionValue, useMotionValueEvent, type MotionValue } from 'motion/react'
import { distanceToCard, fanPitch, indexFor, releasePosition } from '../lib/publication-fan'
import { shelfIndex, shelfPitch, shelfTravel } from '../lib/literature-carousel'
import { settleSpring } from '../lib/motion'

interface Drag {
  pointer: number
  x: number
  y: number
  start: number
  step: number
  lastX: number
  lastTime: number
  velocity: number
  moved: boolean
}

// The publication fan loops. The reading shelf has a first and last item.
// They share gesture recognition, focus hand-off, velocity and motion policy.
export function useCardTrack(count: number, initial: number, fanSpread?: MotionValue<number>) {
  const shelf = !fanSpread
  const stage = useRef<HTMLDivElement>(null)
  const position = useMotionValue(initial)
  const [current, setCurrent] = useState(initial)
  const active = useRef(initial)
  const goal = useRef(initial)
  const drag = useRef<Drag | null>(null)
  const wheelTimer = useRef<number | undefined>(undefined)
  const skipClick = useRef(false)
  const restoreFocus = useRef(false)
  const clamp = useCallback(
    (value: number) => (!shelf && count > 2 ? value : Math.max(0, Math.min(count - 1, value))),
    [count, shelf]
  )
  const width = useCallback(
    () =>
      stage.current?.querySelector<HTMLElement>(shelf ? '.folio-slot' : '.fan-slot')?.offsetWidth ??
      260,
    [shelf]
  )
  const cancelWheel = useCallback(() => {
    window.clearTimeout(wheelTimer.current)
    wheelTimer.current = undefined
  }, [])
  // Key repeats can enqueue several springs in one animation frame. Stop
  // the previous driver and revoke its writes before accepting a new intent.
  const driver = useRef<{ stop?: () => void } | null>(null)
  const interrupt = useCallback(() => {
    const previous = driver.current
    driver.current = null
    previous?.stop?.()
  }, [])
  const place = useCallback(
    (index: number) => {
      interrupt()
      position.jump(index)
    },
    [interrupt, position]
  )
  const settle = useCallback(
    (destination: number) => {
      cancelWheel()
      const next = clamp(Math.round(destination))
      goal.current = next
      if (motionPolicy.matches || Math.abs(next - position.get()) < 0.001) {
        place(next)
      } else {
        interrupt()
        const run: { stop?: () => void } = {}
        driver.current = run
        const animation = animate(position.get(), next, {
          ...settleSpring,
          restSpeed: 0.015,
          restDelta: 0.001,
          velocity: position.getVelocity(),
          onUpdate(value) {
            if (driver.current === run) position.set(value)
          },
          onComplete() {
            if (driver.current !== run) return
            driver.current = null
            position.jump(next)
          }
        })
        run.stop = () => animation.stop()
      }
    },
    [cancelWheel, clamp, position, place, interrupt]
  )
  const shift = (delta: number) => settle(goal.current + delta)
  // The long index is a direct scrubber. A jump doesn't need to stop on
  // every intervening cover or enqueue its PDF for rendering.
  const scrub = (index: number) => {
    cancelWheel()
    fanSpread?.jump(1)
    goal.current = index
    place(index)
  }
  const select = (index: number) => {
    const value = position.get()
    if (shelf) {
      if (Math.abs(index - value) > 3) scrub(index)
      else settle(index)
    } else settle(value + distanceToCard(index, value, count))
  }
  useMotionValueEvent(position, 'change', (value) => {
    const index = shelf ? shelfIndex(value, count) : indexFor(value, count)
    if (active.current === index) return
    restoreFocus.current = Boolean(stage.current?.contains(document.activeElement))
    active.current = index
    setCurrent(index)
  })
  useLayoutEffect(() => {
    if (restoreFocus.current && !drag.current) {
      stage.current
        ?.querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus({ preventScroll: true })
    }
    restoreFocus.current = false
  }, [current])

  useEffect(() => {
    const element = stage.current!
    let wheelStep = 0
    let requested = 0
    let pageGestureUntil = 0
    const reduced = motionPolicy
    const preferStill = () => {
      if (!reduced.matches) return
      fanSpread?.jump(1)
      cancelWheel()
      place(goal.current)
    }
    const wheel = (e: WheelEvent) => {
      if (count < 2 || e.ctrlKey || e.metaKey || drag.current) return
      // A mouse notch over a cover turns one poster. Leave gaps, smooth
      // vertical trackpad gestures and an ongoing page scroll to the index.
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY)
      if (!horizontal && !e.shiftKey) {
        const overCard =
          e.target instanceof Element && e.target.closest(shelf ? '.folio-card' : '.fan-card')
        const notch = Math.abs(e.deltaX) < 1 && (e.deltaMode === 1 || Math.abs(e.deltaY) >= 72)
        if (!notch || !overCard || e.timeStamp < pageGestureUntil) {
          pageGestureUntil = e.timeStamp + 190
          return
        }
        const next = clamp(goal.current + Math.sign(e.deltaY))
        if (next === goal.current) return
        e.preventDefault()
        settle(next)
        return
      }
      const delta = horizontal ? e.deltaX : e.deltaY
      if (!delta) return
      e.preventDefault()
      if (wheelTimer.current === undefined) {
        interrupt()
        wheelStep = Math.min(172, Math.max(94, width() * 0.55))
        requested = position.get()
      }
      const pixels = delta * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? wheelStep : 1)
      const raw = requested + Math.max(-1, Math.min(1, pixels / wheelStep))
      requested = shelf ? shelfTravel(raw, count) : clamp(raw)
      goal.current = clamp(Math.round(requested))
      position.set(reduced.matches ? goal.current : requested)
      cancelWheel()
      wheelTimer.current = window.setTimeout(() => settle(requested), 105)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    reduced.addEventListener('change', preferStill)
    return () => {
      element.removeEventListener('wheel', wheel)
      reduced.removeEventListener('change', preferStill)
      interrupt()
      cancelWheel()
    }
  }, [count, position, settle, clamp, cancelWheel, fanSpread, shelf, width, place, interrupt])

  const begin = (event: PointerEvent<HTMLDivElement>) => {
    skipClick.current = false
    if (count < 2 || !event.isPrimary || event.button !== 0) return
    const { clientX: x, clientY: y } = event
    drag.current = {
      pointer: event.pointerId,
      x,
      y,
      start: position.get(),
      step: width() * (shelf ? shelfPitch : fanPitch),
      lastX: x,
      lastTime: event.timeStamp,
      velocity: 0,
      moved: false
    }
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const item = drag.current
    if (!item || item.pointer !== event.pointerId) return
    if (!event.buttons) {
      end(event)
      return
    }
    const distance = item.x - event.clientX
    if (!item.moved) {
      const vertical = Math.abs(item.y - event.clientY)
      if (Math.abs(distance) < 5 && vertical < 5) return
      if (vertical > Math.abs(distance)) {
        drag.current = null
        return
      }
      cancelWheel()
      interrupt()
      item.start = position.get()
      item.moved = true
      skipClick.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.dataset.dragging = 'true'
    }
    const dt = Math.max(1, event.timeStamp - item.lastTime)
    if (dt > 80) item.velocity = 0
    item.velocity = item.velocity * 0.52 + ((item.lastX - event.clientX) / dt / item.step) * 0.48
    item.lastTime = event.timeStamp
    item.lastX = event.clientX
    const raw = item.start + distance / item.step
    const value = shelf ? shelfTravel(raw, count) : clamp(raw)
    goal.current = clamp(Math.round(value))
    position.set(motionPolicy.matches ? goal.current : value)
  }
  const end = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const item = drag.current
    if (!item || item.pointer !== event.pointerId) return
    drag.current = null
    if (!item.moved) return
    delete event.currentTarget.dataset.dragging
    if (stage.current?.contains(document.activeElement)) {
      stage.current
        .querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus({ preventScroll: true })
    }
    const velocity = event.timeStamp - item.lastTime > 75 ? 0 : item.velocity
    const cursor = clamp(item.start + (item.x - item.lastX) / item.step)
    const travel = cursor - item.start
    const snap = releasePosition(cursor, velocity)
    const deliberate =
      Math.abs(travel) > 0.28 && Math.abs(velocity) < 0.001 && snap === Math.round(item.start)
    settle(cancelled ? item.start : deliberate ? snap + Math.sign(travel) : snap)
  }
  const navigate = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || count < 2)
      return
    switch (event.key) {
      case 'ArrowLeft':
        shift(-1)
        break
      case 'ArrowRight':
        shift(1)
        break
      case 'Home':
        select(0)
        break
      case 'End':
        select(count - 1)
        break
      default:
        return
    }
    event.preventDefault()
  }
  return {
    position,
    current,
    stage,
    select,
    shift,
    scrub,
    navigate,
    handlers: {
      onPointerDown: begin,
      onPointerMove: move,
      onPointerUp: (e: PointerEvent<HTMLDivElement>) => end(e),
      onPointerCancel: (e: PointerEvent<HTMLDivElement>) => end(e, true),
      onLostPointerCapture: (e: PointerEvent<HTMLDivElement>) => end(e, true),
      onClickCapture: (e: React.MouseEvent<HTMLDivElement>) => {
        if (skipClick.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
        }
        skipClick.current = false
      }
    }
  }
}
