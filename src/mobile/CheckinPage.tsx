import { useEffect, useState } from 'react'
import { HaloGauge } from '../interface/HaloGauge'
import { MatrixTime } from '../interface/MatrixTime'
import {
  CalendarBlank,
  Briefcase,
  CalendarMinus,
  Play,
  Stop,
  Plus,
  PencilSimple
} from '@phosphor-icons/react'
import type { CheckinEntry, CheckinAbsenceEntry } from '../shared/reports'
import { defaultReportSettings, checkinAbsenceMinutes } from '../shared/reports'
import {
  checkinDuration,
  checkinInputSchema,
  checkinDayParts,
  checkinEndAt,
  checkinAbsenceForDate,
  isOpenCheckin,
  formatDuration,
  checkinStartSchema
} from '../domain/reports'
import { AbsenceEditor } from './AbsenceEditor'
import { workdayTarget } from '../domain/work-calendar'
import { widgetStatistics } from '../domain/widget'
import { localDay } from '../shared/arxiv'
import { mobile } from './controller'
import { DateStrip, type DateMark } from './DateStrip'
import { DurationFields, useDuration } from './DurationFields'
import { dayHeading, shortDay, daysInView } from './dates'
import { Editor, Empty, ErrorMessage, Confirm, formError } from './ui'

const two = (value: number) => String(value).padStart(2, '0')
const clockTime = (date = new Date()) => two(date.getHours()) + ':' + two(date.getMinutes())
const durationClock = (minutes: number) => two(Math.floor(minutes / 60)) + ':' + two(minutes % 60)

function AttendanceDial({ minutes, target }: { minutes: number; target: number | null }) {
  const value = target ? (minutes / target) * 100 : null
  return (
    <HaloGauge
      className="attendance-dial"
      value={value}
      label={value === null ? '—' : Math.round(value) + '%'}
    />
  )
}

function historyMarks(entries: CheckinEntry[], absences: CheckinAbsenceEntry[], date: string) {
  const minutes = new Map<string, number>()
  for (const entry of entries)
    for (const part of checkinDayParts(entry))
      minutes.set(part.date, (minutes.get(part.date) ?? 0) + part.minutes)
  const marks = new Map<string, DateMark>()
  for (const day of daysInView(date, true)) {
    const absence = checkinAbsenceForDate(absences, day)
    const total = minutes.get(day)
    if (absence) {
      const text = absence.kind === 'trip' ? '出差' : '请假'
      marks.set(day, { text, label: text, tone: absence.kind })
    } else if (total !== undefined) {
      const label = total ? formatDuration(total) : '进行中'
      marks.set(day, { text: total ? durationClock(total) : label, label })
    }
  }
  return marks
}

export function CheckinPage({
  entries,
  absences
}: {
  entries: CheckinEntry[]
  absences: CheckinAbsenceEntry[]
}) {
  const [now, setNow] = useState(() => new Date())
  const [editing, setEditing] = useState<CheckinEntry | 'new' | null>(null)
  const [absence, setAbsence] = useState<CheckinAbsenceEntry | 'trip' | 'leave' | null>(null)
  const [finish, setFinish] = useState(false)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [date, setDate] = useState(() => localDay())
  const [scope, setScope] = useState<'month' | 'week' | 'day'>('month')
  const [expanded, setExpanded] = useState(false)
  const active = entries.find(isOpenCheckin)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [active])
  const report = {
    settings: defaultReportSettings,
    stipends: [],
    readingDates: {},
    checkins: entries,
    absences
  }
  const stats = widgetStatistics(report, new Date(date + 'T12:00:00'))
  const month = date.slice(0, 7),
    today = localDay(),
    current = month === today.slice(0, 7)
  const selected = scope === 'day' ? { start: date, end: date } : stats[scope].range
  const visible = entries
    .filter((item) =>
      checkinDayParts(item).some((part) => part.date >= selected.start && part.date <= selected.end)
    )
    .sort((a, b) => (b.date + (b.startTime ?? '')).localeCompare(a.date + (a.startTime ?? '')))
  const away = absences
    .filter((item) => item.startDate <= selected.end && item.endDate >= selected.start)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
  const elapsed = active
    ? Math.max(
        0,
        Math.floor(
          (now.getTime() - new Date(active.date + 'T' + active.startTime).getTime()) / 60000
        )
      )
    : 0
  const open = (entry: CheckinEntry | 'new', ending = false) => {
    setFinish(ending)
    setEditing(entry)
  }
  const begin = async () => {
    setBusy(true)
    setError('')
    try {
      const id = crypto.randomUUID(),
        start = new Date()
      await mobile.edit('checkin', id, {
        id,
        date: localDay(start),
        startTime: clockTime(start),
        durationMinutes: 0,
        notes: '',
        reminderEnabled: false,
        createdAt: start.toISOString()
      })
      setNow(start)
      setDate(localDay(start))
      setScope('day')
    } catch (failure) {
      setError(formError(failure))
    } finally {
      setBusy(false)
    }
  }
  const saved = (day?: string) => {
    if (day) {
      setDate(day)
      if (scope === 'week' && (day < selected.start || day > selected.end)) setScope('month')
    }
    setNow(new Date())
    setEditing(null)
    setAbsence(null)
  }
  const total =
    scope === 'day' || (scope === 'month' && date === today) ? stats.today : stats[scope]
  const monthGoal = workdayTarget(stats.month.range, absences)
  const caption =
    scope === 'month' && date === today
      ? '今日已记录'
      : scope === 'month'
        ? current
          ? '本月累计'
          : Number(date.slice(5, 7)) + ' 月累计'
        : scope === 'week'
          ? shortDay(selected.start) + ' – ' + shortDay(selected.end)
          : date === today
            ? '今日已记录'
            : dayHeading(date)
  const heading =
    scope === 'day'
      ? shortDay(date) + '记录'
      : scope === 'week'
        ? '当周记录'
        : (current ? '本月' : Number(date.slice(5, 7)) + ' 月') + '记录'
  return (
    <>
      <DateStrip
        name="打卡日历"
        value={date}
        month
        collapsed={!expanded}
        marks={historyMarks(entries, absences, date)}
        onChange={(key) => {
          setDate(key)
          setScope('day')
        }}
        onPeriod={(key) => {
          setDate(key)
          setScope('month')
        }}
        onToggle={() => setExpanded(!expanded)}
      />
      <section className="attendance-today" aria-label="打卡统计">
        <div className="dial-block">
          <AttendanceDial minutes={total.minutes} target={total.target} />
          <div>
            <span>{caption}</span>
            <strong aria-label={formatDuration(total.minutes)}>
              <MatrixTime value={durationClock(total.minutes)} />
            </strong>
            <p>
              {total === stats.today && stats.today.absence
                ? (stats.today.absence.kind === 'trip' ? '出差' : '请假') + ' · 不计入目标'
                : total.target === null
                  ? '工作日历待更新'
                  : total.target
                    ? '目标 ' + formatDuration(total.target)
                    : '无需打卡'}
            </p>
          </div>
        </div>
        {active && (
          <button className="active-checkin" onClick={() => open(active)}>
            <span className="live-dot" />
            <span>
              {active.date === today ? '' : shortDay(active.date) + ' '}
              {active.startTime} 开始 · 已用 {durationClock(elapsed)}
            </span>
            <PencilSimple size={17} />
          </button>
        )}
        {(active || date === today) && (
          <button
            className={`button ${active ? 'warm' : 'primary'}`}
            disabled={busy}
            onClick={() => (active ? open(active, true) : void begin())}
          >
            {active ? <Stop size={18} weight="fill" /> : <Play size={18} weight="fill" />}
            {active ? '结束打卡' : '开始打卡'}
          </button>
        )}
        <div className="attendance-actions">
          <button onClick={() => open('new')}>
            <Plus size={17} weight="bold" />
            补录
          </button>
          <button onClick={() => setAbsence('trip')}>
            <Briefcase size={18} />
            出差
          </button>
          <button onClick={() => setAbsence('leave')}>
            <CalendarMinus size={18} />
            请假
          </button>
        </div>
      </section>
      <ErrorMessage error={error} />
      <div className="attendance-periods">
        {(['week', 'month'] as const).map((kind) => (
          <button key={kind} aria-pressed={scope === kind} onClick={() => setScope(kind)}>
            <span>
              {kind === 'week'
                ? today >= stats.week.range.start && today <= stats.week.range.end
                  ? '本周'
                  : '所选周'
                : current
                  ? '本月'
                  : Number(date.slice(5, 7)) + ' 月'}
            </span>
            <strong>
              {(stats[kind].minutes / 60).toLocaleString('zh-CN', { maximumFractionDigits: 1 })}
              <small> 小时</small>
            </strong>
            <progress
              value={Math.min(stats[kind].percent ?? 0, 100)}
              max={100}
              aria-label={kind === 'week' ? '当周打卡目标进度' : '当月打卡目标进度'}
            />
            <span>
              {stats[kind].target === null
                ? '目标待更新'
                : stats[kind].target === 0
                  ? '当期无需打卡'
                  : `目标 ${stats[kind].target / 60} 小时 · ${stats[kind].percent ?? 0}%`}
            </span>
          </button>
        ))}
      </div>
      {monthGoal.deductionMinutes > 0 && (
        <p className="target-note" role="status">
          {Number(date.slice(5, 7))} 月出差及请假合计{' '}
          {monthGoal.deductionMinutes / checkinAbsenceMinutes} 天
          {monthGoal.known
            ? ' · 目标已扣减 ' +
              Math.min(monthGoal.days * 12, monthGoal.deductionMinutes / 60) +
              ' 小时'
            : ''}
        </p>
      )}
      <div className="section-title checkin-tools">
        <h2>{heading}</h2>
        {scope === 'day' && (
          <button className="inline-link" onClick={() => setScope('month')}>
            整月明细
          </button>
        )}
        <button
          className="inline-link"
          onClick={(event) => {
            setExpanded(!expanded)
            event.currentTarget.closest('.mobile-scroll')?.scrollTo({ top: 0 })
          }}
        >
          <CalendarBlank size={17} />
          {expanded ? '收起日历' : '历史记录'}
        </button>
      </div>
      {away.length > 0 && (
        <ul className="absence-list">
          {away.map((item) => {
            const name = item.kind === 'trip' ? '出差' : '请假'
            return (
              <li key={item.id}>
                <button
                  data-kind={item.kind}
                  aria-label={`编辑${name} ${item.startDate}`}
                  onClick={() => setAbsence(item)}
                >
                  {item.kind === 'trip' ? <Briefcase size={21} /> : <CalendarMinus size={21} />}
                  <span>
                    <strong>{name}</strong> {shortDay(item.startDate)}
                    {item.endDate !== item.startDate ? ' – ' + shortDay(item.endDate) : ''}
                    {item.notes && <small>{item.notes}</small>}
                  </span>
                  <PencilSimple size={17} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {!visible.length && !away.length && (
        <Empty title="还没有打卡记录">点“补录”添加已完成的研究时段。</Empty>
      )}
      {!!visible.length && (
        <ul className="checkin-list">
          {visible.map((item) => {
            const parts = checkinDayParts(item).filter(
              (p) => p.date >= selected.start && p.date <= selected.end
            )
            const counted = parts
              .filter((p) => !checkinAbsenceForDate(absences, p.date))
              .reduce((sum, p) => sum + p.minutes, 0)
            const omitted = parts.some((p) => checkinAbsenceForDate(absences, p.date))
            return (
              <li key={item.id}>
                <button
                  aria-label={`编辑 ${item.date} ${item.startTime ?? '时长'} 打卡`}
                  onClick={() => open(item)}
                >
                  <span className="checkin-main">
                    <strong>{shortDay(item.date)}</strong>
                    <span>
                      {item.startTime
                        ? `${item.startTime} — ${item.endTime ?? '进行中'}${item.endsNextDay ? '（次日）' : ''}`
                        : '历史时长记录'}
                    </span>
                    {item.notes && <span>{item.notes}</span>}
                    {omitted && !isOpenCheckin(item) && <span>出差或请假时段未计入</span>}
                  </span>
                  <strong>
                    {isOpenCheckin(item)
                      ? '进行中'
                      : omitted && !counted
                        ? '不计入'
                        : formatDuration(counted)}
                  </strong>
                  <PencilSimple size={18} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {editing && (
        <CheckinEditor
          entry={editing === 'new' ? null : editing}
          ending={finish}
          initialDate={date}
          close={() => setEditing(null)}
          saved={saved}
        />
      )}
      {absence && (
        <AbsenceEditor
          entry={typeof absence === 'string' ? null : absence}
          initialDate={date}
          initialKind={typeof absence === 'string' ? absence : absence.kind}
          close={() => setAbsence(null)}
          saved={saved}
        />
      )}
    </>
  )
}

function CheckinEditor({
  entry,
  initialDate,
  ending,
  close,
  saved
}: {
  entry: CheckinEntry | null
  initialDate: string
  ending: boolean
  close: () => void
  saved: (date?: string) => void
}) {
  const active = Boolean(entry && isOpenCheckin(entry))
  const legacy = Boolean(entry && !entry.startTime)
  const [durationOnly, setDurationOnly] = useState(legacy)
  const duration = useDuration(entry?.durationMinutes ?? 0)
  const [open, setOpen] = useState(active && !ending)
  const [date, setDate] = useState(entry?.date ?? initialDate),
    [start, setStart] = useState(entry?.startTime ?? (legacy ? '' : '09:00'))
  const [end, setEnd] = useState(
    entry?.endTime ?? (legacy ? '' : active || initialDate === localDay() ? clockTime() : '10:00')
  )
  const [nextDay, setNextDay] = useState(
    entry?.endsNextDay ?? Boolean(active && entry!.date < localDay())
  )
  const [notes, setNotes] = useState(entry?.notes ?? ''),
    [error, setError] = useState('')
  const [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false)
  const save = async (remove: boolean) => {
    setBusy(true)
    setError('')
    try {
      const id = entry?.id ?? crypto.randomUUID()
      const base = { id, createdAt: entry?.createdAt ?? new Date().toISOString(), date, notes }
      let value: CheckinEntry | null = null
      if (!remove) {
        if (durationOnly) value = { ...entry!, ...base, durationMinutes: duration.read() }
        else if (open) {
          const fields = checkinStartSchema.parse({
            date,
            startTime: start,
            notes,
            reminderEnabled: entry?.reminderEnabled ?? false
          })
          if (new Date(date + 'T' + start).getTime() > Date.now())
            throw new Error('开始打卡的时间不能晚于现在。')
          value = { ...base, ...fields, durationMinutes: 0 }
        } else {
          const fields = checkinInputSchema.parse({
            date,
            startTime: start,
            endTime: end,
            endsNextDay: nextDay,
            notes
          })
          if (active && checkinEndAt(fields)! > Date.now())
            throw new Error('结束时间不能晚于现在。')
          value = {
            ...base,
            ...fields,
            durationMinutes: checkinDuration(start, end, nextDay),
            reminderEnabled: active ? false : (entry?.reminderEnabled ?? false)
          }
        }
      }
      await mobile.edit('checkin', id, value, entry)
      saved(value?.date)
    } catch (failure) {
      setError(formError(failure))
      setBusy(false)
    }
  }
  return (
    <Editor title={entry ? (active && !open ? '结束打卡' : '编辑打卡') : '补录打卡'} close={close}>
      <form
        className="edit-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
      >
        <label>
          日期
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {legacy && (
          <label className="check-label">
            <input
              type="checkbox"
              checked={!durationOnly}
              onChange={(e) => setDurationOnly(!e.target.checked)}
            />
            补充起止时间
          </label>
        )}
        {active && (
          <label className="check-label">
            <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
            保持打卡进行中
          </label>
        )}
        {durationOnly ? (
          <DurationFields duration={duration} />
        ) : (
          <>
            <div className="form-pair">
              <label>
                开始时间
                <input
                  type="time"
                  required
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              {!open && (
                <label>
                  结束时间
                  <input
                    type="time"
                    required
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
              )}
            </div>
            {!open && (
              <>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={nextDay}
                    onChange={(e) => setNextDay(e.target.checked)}
                  />
                  结束于次日
                </label>
                <p className="duration-preview">
                  本次时长 <strong>{formatDuration(checkinDuration(start, end, nextDay))}</strong>
                </p>
              </>
            )}
          </>
        )}
        <label>
          备注
          <textarea
            rows={3}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="记录这段时间做了什么"
          />
        </label>
        <ErrorMessage error={error} />
        <button type="submit" className="button primary full" disabled={busy}>
          {busy ? '正在保存…' : '保存打卡'}
        </button>
        {entry && !deleting && (
          <button
            type="button"
            className="button text-danger"
            disabled={busy}
            onClick={() => setDeleting(true)}
          >
            删除打卡
          </button>
        )}
        {deleting && (
          <Confirm
            text="删除后会同步到电脑。"
            busy={busy}
            accept={() => void save(true)}
            cancel={() => setDeleting(false)}
          />
        )}
      </form>
    </Editor>
  )
}
