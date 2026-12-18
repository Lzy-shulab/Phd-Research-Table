import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { Submission } from '../../../shared/types'
import { daysUntil } from '../../../shared/submissions'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { submissionStageColor } from '../../lib/submission-color'

function stageDateLabel(date: string, today: string) {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return year === Number(today.slice(0, 4)) ? `${month}月${day}日` : `${year}年${month}月${day}日`
}

function FlightLeg({ start, end }: { start: string; end: string }) {
  const days = daysUntil(end, start)
  return (
    <div className="stage-leg">
      <svg viewBox="0 0 180 24" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 22Q90 -10 180 22"
          pathLength="100"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {days >= 0 && (
        <span aria-label={days === 0 ? '同日进入下一阶段' : `距下一阶段 ${days} 天`}>
          {days === 0 ? '同日' : `${days} 天`}
        </span>
      )}
    </div>
  )
}

// The plane is a reading cursor. Only the last recorded event owns aria-current.
export function SubmissionRoute({ submission, today }: { submission: Submission; today: string }) {
  const { stages } = submission
  const last = stages.length - 1
  const list = useRef<HTMLOListElement>(null)
  const plane = useRef<SVGSVGElement>(null)
  const flight = useRef<Animation | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const cursor = Math.min(hovered ?? focused ?? last, last)
  const reduced = useReducedMotion()
  const multiple = last > 0

  useLayoutEffect(() => {
    const marker = plane.current
    const grid = list.current
    if (!marker || !grid) return
    const stopped = grid.children[cursor] as HTMLElement
    const land = (animate: boolean) => {
      const x = stopped.offsetLeft
      const y = stopped.offsetTop
      const target = `translate(${x}px, ${y}px)`
      if (marker.style.transform === target && !reduced) return
      const origin =
        marker.style.transform && !reduced && animate
          ? new DOMMatrixReadOnly(getComputedStyle(marker).transform)
          : null
      flight.current?.cancel()
      marker.style.transform = target
      if (!origin) return
      // Crossing a line break must never fly through a title or date.
      const crossesRow = Math.abs(origin.m42 - y) > 28
      if (crossesRow) {
        flight.current = marker.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 140 })
        return
      }
      // Lift clear of the day labels before crossing the track. Start from
      // the composited position, even if another flight was interrupted.
      const dx = x - origin.m41
      const lift = Math.min(1, Math.abs(dx) / 100)
      const cruise = (p: number, height: number, bank: number) => ({
        transform: `translate(${origin.m41 + dx * p}px, ${y - height * lift}px) rotate(${bank * lift}deg) scale(.82)`
      })
      flight.current = marker.animate(
        [
          { transform: origin.toString() },
          cruise(0.08, 17, -9),
          cruise(0.5, 21, 0),
          cruise(0.92, 17, 8),
          { transform: target }
        ],
        { duration: Math.min(380, 206 + Math.abs(dx) * 0.2), easing: 'cubic-bezier(.27,.66,.3,1)' }
      )
    }
    land(true)
    const observer = new ResizeObserver(() => land(false))
    observer.observe(grid)
    return () => observer.disconnect()
  }, [cursor, reduced, stages])

  useLayoutEffect(
    () => () => {
      flight.current?.cancel()
    },
    []
  )

  function navigate(event: KeyboardEvent<HTMLLIElement>, index: number) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    let next: number
    switch (event.key) {
      case 'ArrowRight':
        next = Math.min(index + 1, last)
        break
      case 'ArrowLeft':
        next = Math.max(index - 1, 0)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = last
        break
      default:
        return
    }
    event.preventDefault()
    setHovered(null)
    const target = list.current?.children[next] as HTMLElement
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }

  return (
    <div
      className="submission-timeline"
      style={{ '--stage-count': stages.length } as CSSProperties}
    >
      {multiple && (
        <div
          className="submission-progress"
          role="progressbar"
          aria-label={`${submission.title} 已记录状态`}
          aria-valuemin={0}
          aria-valuemax={stages.length}
          aria-valuenow={stages.length}
          aria-valuetext={`已记录 ${stages.length} 个状态`}
        />
      )}
      <ol
        ref={list}
        className="submission-stages"
        aria-label="已记录的投稿状态"
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setFocused(null)}
      >
        {stages.map((stage, index) => (
          <li
            key={stage.id}
            data-testid="submission-stage"
            className={`submission-stage ${index === last ? 'is-current' : ''}`}
            style={{ '--stage-color': submissionStageColor(stage.name) } as CSSProperties}
            aria-current={index === last ? 'step' : undefined}
            tabIndex={multiple ? (Math.min(focused ?? last, last) === index ? 0 : -1) : undefined}
            data-preview={multiple && cursor === index}
            onPointerEnter={(event) => {
              if (multiple && event.pointerType !== 'touch') setHovered(index)
            }}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) {
                setHovered(null)
                setFocused(index)
              }
            }}
            onKeyDown={(event) => navigate(event, index)}
          >
            <span className="submission-stage-name" title={stage.name}>
              <i className="submission-status-dot" aria-hidden="true" />
              {stage.name}
            </span>
            <time className="stage-date" dateTime={stage.occurredOn} title={stage.occurredOn}>
              {stageDateLabel(stage.occurredOn, today)}
            </time>
            {index < last && (
              <FlightLeg start={stage.occurredOn} end={stages[index + 1]!.occurredOn} />
            )}
          </li>
        ))}
      </ol>
      {multiple && (
        <svg
          className="route-plane"
          ref={plane}
          viewBox="0 0 30 24"
          aria-hidden="true"
          style={{ color: submissionStageColor(stages[cursor]!.name) }}
        >
          <path d="M1 6 29 1 17 23 13 14Z" fill="currentColor" />
          <path d="M1 6 29 1 11 11Z" fill="white" opacity=".48" />
          <path d="M11 11 29 1 13 14 7 19Z" fill="currentColor" />
          <path d="M7 19 13 14 15 18Z" fill="#071c43" opacity=".7" />
          <path d="M13 14 29 1 17 23Z" fill="currentColor" />
          <path d="m13 14 14-11" stroke="white" strokeWidth="1.1" opacity=".7" />
        </svg>
      )}
    </div>
  )
}
