import { motionPolicy } from '../../lib/motion-preference'
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject
} from 'react'
import { createPortal } from 'react-dom'
import { addDays, addMonths, parseISO, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useWorkbench } from '../../stores/workbench'
import { useTasks } from '../../hooks/use-tasks'
import { useClock } from '../../hooks/use-clock'
import { usePreviewAnchor } from '../../hooks/use-preview-anchor'
import type { ColorKey, Task } from '../../../shared/types'
import { dateKey, formatDate } from '../../lib/dates'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'

type CalendarEntry = { task: Task; color: ColorKey }

function DayLeaf({
  button,
  entries,
  date
}: {
  button: HTMLButtonElement
  entries: CalendarEntry[]
  date: Date
}) {
  const leaf = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = leaf.current!
    const day = button.getBoundingClientRect()
    const rail = button.closest('.sidebar')!.getBoundingClientRect()
    element.style.left = Math.round(rail.right + 8) + 'px'
    element.style.top =
      Math.max(60, Math.min(day.top - 26, innerHeight - element.offsetHeight - 74)) + 'px'
  }, [button, entries])
  return createPortal(
    <div ref={leaf} className="day-leaf" aria-hidden="true">
      <div className="day-leaf-sheet">
        <div className="day-leaf-header">
          <strong>{date.getDate()}</strong>
          <span className="day-leaf-date">
            {formatDate(date, 'yyyy年M月')}
            <span>{formatDate(date, 'EEEE')}</span>
          </span>
          <span>{entries.length} 项安排</span>
        </div>
        <ul>
          {entries.slice(0, 3).map(({ task, color }) => (
            <li key={task.id}>
              <i className={`project-dot project-${color}`} />
              <span>{task.title}</span>
              {task.startTime && <time>{task.startTime}</time>}
            </li>
          ))}
        </ul>
        {entries.length > 3 && <div className="day-leaf-more">还有 {entries.length - 3} 项</div>}
      </div>
    </div>,
    document.body
  )
}

export function MiniCalendar({
  value,
  onSelect,
  initialFocus
}: {
  value?: string
  onSelect?: (date: string) => void
  initialFocus?: RefObject<HTMLButtonElement | null>
} = {}) {
  const today = dateKey(useClock('day'))
  const tasks = useTasks()
  const projects = useWorkbench((s) => s.projects)
  const dates = useMemo(() => {
    const colors = new Map(projects.map((project) => [project.id, project.colorKey]))
    const byDate = new Map<string, CalendarEntry[]>()
    for (const task of tasks) {
      if (!task.scheduledDate || task.status === 'completed') continue
      const items = byDate.get(task.scheduledDate) ?? []
      items.push({ task, color: colors.get(task.projectId ?? '') ?? 'slate' })
      byDate.set(task.scheduledDate, items)
    }
    for (const items of byDate.values()) {
      items.sort((a, b) => (a.task.startTime || '24:00').localeCompare(b.task.startTime || '24:00'))
    }
    return byDate
  }, [projects, tasks])
  const preview = usePreviewAnchor(!onSelect)
  const previewDate = preview.anchor?.dataset.day
  const entries = previewDate && dates.get(previewDate)
  const calendarSelected = useWorkbench((s) => (s.view === 'calendar' ? s.calendarDate : null))
  const selected = onSelect ? value : calendarSelected
  const setCalendar = useWorkbench((s) => s.setCalendar)
  const anchor = selected || today
  const [position, setPosition] = useState({ anchor, day: anchor })
  const active = position.anchor === anchor ? position.day : anchor
  const month = active.slice(0, 7)
  const localFocus = useRef<HTMLButtonElement>(null)
  const target = initialFocus ?? localFocus
  const pendingFocus = useRef(false)
  const grid = useRef<HTMLDivElement>(null)
  const previousMonth = useRef(month)

  // A 42-day grid has one tab stop. Arrow keys move the focus without changing
  // a task's date, while Enter and Space keep the native button activation.
  const days = useMemo(() => {
    const first = startOfWeek(parseISO(month + '-01'), { weekStartsOn: 1 })
    return Array.from({ length: 42 }, (_, index) => {
      const date = addDays(first, index)
      return {
        date,
        key: dateKey(date),
        label: formatDate(date, 'yyyy年M月d日'),
        title: formatDate(date)
      }
    })
  }, [month])
  useLayoutEffect(() => {
    if (pendingFocus.current) target.current?.focus({ preventScroll: true })
    pendingFocus.current = false
  }, [active, target])
  useLayoutEffect(() => {
    const previous = previousMonth.current
    previousMonth.current = month
    if (previous === month || motionPolicy.matches) return
    const animation = grid.current?.animate(
      [
        { opacity: 0.55, transform: `translateX(${previous < month ? 5 : -5}px)` },
        { opacity: 1, transform: 'none' }
      ],
      { duration: 175, easing: 'cubic-bezier(.2,.82,.25,1)' }
    )
    return () => animation?.cancel()
  }, [month])

  const move = (date: Date, focus = false) => {
    if (date.getFullYear() < 1000 || date.getFullYear() > 9999) return
    const day = dateKey(date)
    if (day === active) return
    pendingFocus.current = focus
    setPosition({ anchor, day })
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    const first = startOfWeek(date, { weekStartsOn: 1 })
    const step = event.shiftKey ? 12 : 1
    let next: Date
    switch (event.key) {
      case 'ArrowLeft':
        next = addDays(date, -1)
        break
      case 'ArrowRight':
        next = addDays(date, 1)
        break
      case 'ArrowUp':
        next = addDays(date, -7)
        break
      case 'ArrowDown':
        next = addDays(date, 7)
        break
      case 'PageUp':
        next = addMonths(date, -step)
        break
      case 'PageDown':
        next = addMonths(date, step)
        break
      case 'Home':
        next = first
        break
      case 'End':
        next = addDays(first, 6)
        break
      default:
        return
    }
    event.preventDefault()
    move(next, true)
  }
  return (
    <section className="mini-calendar" aria-label="日期导航">
      <div className="mini-calendar-heading">
        <span aria-live="polite">{formatDate(parseISO(active), 'yyyy年M月')}</span>
        <div>
          <Button
            variant="ghost"
            className="icon-button small"
            aria-label="上个月"
            onClick={() => move(addMonths(parseISO(active), -1))}
          >
            <ChevronLeft size={14} />
          </Button>
          <Button
            variant="ghost"
            className="icon-button small"
            aria-label="下个月"
            onClick={() => move(addMonths(parseISO(active), 1))}
          >
            <ChevronRight size={14} />
          </Button>
        </div>
      </div>
      <div ref={grid} className="mini-calendar-grid">
        {['一', '二', '三', '四', '五', '六', '日'].map((day, i) => (
          <span key={i} className="weekday">
            {day}
          </span>
        ))}
        {days.map(({ date, key, label, title }) => {
          const items = dates.get(key)
          const peek = !onSelect && items
          return (
            <button
              key={key}
              data-day={key}
              ref={active === key ? target : undefined}
              type="button"
              title={onSelect ? title : peek ? undefined : `在日历中查看 ${title}`}
              aria-label={label}
              aria-description={
                peek
                  ? `${items.length} 项安排，` +
                    items
                      .slice(0, 3)
                      .map(({ task }) => task.title)
                      .join('，')
                  : undefined
              }
              aria-current={key === today ? 'date' : undefined}
              aria-pressed={key === selected}
              tabIndex={key === active ? 0 : -1}
              onPointerEnter={(event) => {
                if (peek && event.pointerType === 'mouse' && !event.buttons)
                  preview.show(event.currentTarget, false)
              }}
              onPointerLeave={preview.dismiss}
              onFocus={(event) => {
                if (peek && event.currentTarget.matches(':focus-visible'))
                  preview.show(event.currentTarget, true)
              }}
              onBlur={preview.dismiss}
              onKeyDown={(event) => navigate(event, date)}
              onClick={() => {
                preview.dismiss()
                if (onSelect) onSelect(key)
                else setCalendar(key, 'day')
              }}
              className={cn(
                'mini-day',
                !key.startsWith(month) && 'outside',
                key === today && 'is-today',
                selected === key && 'is-selected'
              )}
            >
              <span>{date.getDate()}</span>
              {peek ? (
                <span className="day-projects" aria-hidden="true">
                  {[...new Set(items.map((entry) => entry.color))].slice(0, 3).map((color) => (
                    <i key={color} className={`project-${color}`} />
                  ))}
                </span>
              ) : (
                items && <i />
              )}
            </button>
          )
        })}
      </div>
      {preview.anchor && previewDate && entries && (
        <DayLeaf button={preview.anchor} entries={entries} date={parseISO(previewDate)} />
      )}
    </section>
  )
}
