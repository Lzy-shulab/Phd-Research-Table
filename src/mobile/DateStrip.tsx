import { useRef, type TouchEvent } from 'react'
import {
  CalendarBlank,
  CalendarDots,
  CaretDown,
  CaretLeft,
  CaretRight
} from '@phosphor-icons/react'
import { localDay } from '../shared/arxiv'
import { changePeriod, daysInView, monthHeading, weekdays } from './dates'
import { isCalendarDate } from '../domain/validation'

export type DateMark = {
  label: string
  text?: string
  tone?: 'muted' | 'warm' | 'complete' | 'credit' | 'expense' | 'trip' | 'leave' | 'tentative'
}

interface DateStripProps {
  value: string
  onChange: (day: string, fromGrid?: boolean) => void
  month: boolean
  onToggle?: () => void
  onPeriod?: (day: string) => void
  collapsed?: boolean
  marks: ReadonlyMap<string, DateMark>
  name: string
}

export function DateStrip({
  value,
  onChange,
  month,
  onToggle,
  onPeriod,
  collapsed = false,
  marks,
  name
}: DateStripProps) {
  const origin = useRef<{ x: number; y: number } | null>(null)
  const today = localDay()
  const period = month ? '月' : '周'
  const dates = daysInView(value, month)
  const move = (by: number) => (onPeriod ?? onChange)(changePeriod(value, month, by))
  const finish = (event: TouchEvent) => {
    const point = event.changedTouches[0],
      start = origin.current
    origin.current = null
    if (!point || !start) return
    const dx = point.clientX - start.x,
      dy = point.clientY - start.y
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.8) move(dx < 0 ? 1 : -1)
  }
  return (
    <section className="date-strip" aria-label={name} data-month={month} data-collapsed={collapsed}>
      <header className="date-tools">
        <label className="jump-date">
          <span>{monthHeading(value)}</span>
          <CaretDown weight="bold" size={13} />
          <input
            type="date"
            aria-label={name + '跳转日期'}
            value={value}
            onChange={(e) => {
              if (isCalendarDate(e.target.value)) onChange(e.target.value)
            }}
            onClick={(e) => e.currentTarget.showPicker?.()}
          />
        </label>
        <button className="today-link" onClick={() => onChange(today)}>
          今天
        </button>
        <button aria-label={'上一' + period} onClick={() => move(-1)}>
          <CaretLeft size={17} weight="bold" />
        </button>
        <button aria-label={'下一' + period} onClick={() => move(1)}>
          <CaretRight size={17} weight="bold" />
        </button>
        {onToggle && (
          <button
            aria-label={month && !collapsed ? '收起月历' : '展开月历'}
            aria-expanded={month && !collapsed}
            onClick={onToggle}
          >
            {month && !collapsed ? <CalendarBlank size={21} /> : <CalendarDots size={21} />}
          </button>
        )}
      </header>
      <div
        className="date-grid"
        hidden={collapsed}
        key={dates[0] + period}
        onTouchStart={(event) => {
          const point = event.touches[0]
          origin.current =
            point && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
        }}
        onTouchEnd={finish}
        onTouchCancel={() => {
          origin.current = null
        }}
      >
        {month &&
          weekdays.map((text) => (
            <span className="week-title" key={text}>
              {text}
            </span>
          ))}
        {dates.map((day, index) => {
          const outside = month && day.slice(0, 7) !== value.slice(0, 7)
          const mark = outside ? undefined : marks.get(day)
          return (
            <button
              type="button"
              key={day}
              className="date-cell"
              aria-pressed={day === value}
              aria-current={day === today ? 'date' : undefined}
              aria-label={day + (mark ? ' ' + mark.label : '')}
              data-outside={outside}
              data-tone={mark?.tone}
              data-marked={Boolean(mark)}
              onClick={() => onChange(day, true)}
            >
              {!month && <span className="week-title">{weekdays[index]}</span>}
              <strong>{Number(day.slice(-2))}</strong>
              {mark?.text ? (
                <small
                  data-medium={mark.text.length > 5 && mark.text.length <= 6}
                  data-long={mark.text.length > 6}
                >
                  {mark.text}
                </small>
              ) : (
                <i aria-hidden="true" />
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
