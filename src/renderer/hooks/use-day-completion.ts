import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import type { Task } from '../../shared/types'
import { motionPolicy } from '../lib/motion-preference'

interface CheckOrigin {
  id: string
  x: number
  y: number
  focus: HTMLButtonElement | null
  keyboard: boolean
  rows: { node: HTMLElement; top: number }[]
}

// Capture the visible rows on activation, but confirm the action only after
// the saved task has actually appeared in the day's completed set.
export function useDayCompletion(completed: Task[]) {
  const origin = useRef<CheckOrigin | null>(null)
  const mark = useRef<HTMLSpanElement>(null)
  function capture(event: MouseEvent<HTMLDivElement>) {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('.today-task-section .task-checkbox')
        : null
    if (!button) return
    const body = event.currentTarget
    const box = button.getBoundingClientRect()
    const bounds = body.getBoundingClientRect()
    const row = button.closest<HTMLElement>('.task-row')!
    const adjacent = row.nextElementSibling ?? row.previousElementSibling
    const rows: CheckOrigin['rows'] = []
    if (!motionPolicy.matches) {
      for (
        let node = row.nextElementSibling;
        node instanceof HTMLElement;
        node = node.nextElementSibling
      ) {
        const top = node.getBoundingClientRect().top
        if (top > bounds.bottom + row.offsetHeight) break
        rows.push({ node, top })
      }
    }
    origin.current = {
      id: button.value,
      x: box.left - bounds.left,
      y: box.top - bounds.top + body.scrollTop,
      keyboard: event.detail === 0,
      focus: adjacent?.querySelector<HTMLButtonElement>('.task-checkbox') ?? null,
      rows
    }
  }

  useLayoutEffect(() => {
    const before = origin.current
    const stamp = mark.current
    if (!before || !stamp || !completed.some((task) => task.id === before.id)) return
    origin.current = null
    if (before.keyboard && document.activeElement === document.body) {
      const next = before.focus?.isConnected
        ? before.focus
        : stamp.parentElement?.querySelector<HTMLElement>(
            '.today-task-section .task-checkbox, .today-collapsible summary'
          )
      next?.focus({ preventScroll: true })
      next?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    if (motionPolicy.matches) return
    const offsets = before.rows
      .filter((row) => row.node.isConnected)
      .map(({ node, top }) => ({ node, delta: top - node.getBoundingClientRect().top }))
    const animations = offsets
      .filter(({ delta }) => delta > 1)
      .map(({ node, delta }) =>
        node.animate([{ translate: `0 ${delta}px` }, { translate: '0 0' }], {
          duration: 245,
          easing: 'cubic-bezier(.36,.36,.23,1)'
        })
      )
    stamp.style.left = before.x + 'px'
    stamp.style.top = before.y + 'px'
    animations.push(
      stamp.animate(
        [
          { opacity: 1, transform: 'scale(.86)' },
          { opacity: 1, transform: 'scale(1.04)', offset: 0.35 },
          { opacity: 0, transform: 'translateY(-20px) scale(.68)' }
        ],
        { duration: 165, easing: 'ease-out' }
      )
    )
    return () => animations.forEach((animation) => animation.cancel())
  }, [completed])
  return { capture, mark }
}
