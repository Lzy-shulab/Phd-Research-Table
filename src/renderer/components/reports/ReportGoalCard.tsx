import { memo, useId, type CSSProperties } from 'react'
import { BookOpen, Check, Clock3, Orbit } from 'lucide-react'
import type { ReportSnapshot } from '../../../shared/reports'
import { type reportData, formatDuration } from '../../../domain/reports'
import { workdayTarget } from '../../../domain/work-calendar'
import { ReportPeriodPicker } from './ReportPeriodPicker'
import { useReportPeriod } from '../../hooks/use-report-period'

const metrics = [
  { key: 'tasks', label: '完成任务', icon: Check, color: '#58d8ff', end: '#549aff' },
  { key: 'papers', label: '读完论文', icon: BookOpen, color: '#deb2ff', end: '#a080fd' },
  { key: 'checkinMinutes', label: '打卡时长', icon: Clock3, color: '#53f0bb', end: '#1bcabc' }
] as const

function GoalOrbits({ progress }: { progress: (number | null)[] }) {
  const id = useId()
  return (
    <div className="goal-orbits" aria-hidden="true">
      <svg className="orbit-diagram" viewBox="0 0 252 252" fill="none">
        <defs>
          {metrics.map(({ key, color, end }) => (
            <linearGradient key={key} id={id + key} x1="0" x2=".8" y1="0" y2="1">
              <stop stopColor={color} />
              <stop offset="1" stopColor={end} />
            </linearGradient>
          ))}
        </defs>
        <circle
          cx="126"
          cy="126"
          r="120"
          pathLength="120"
          stroke="#d2eaff"
          strokeOpacity=".36"
          strokeDasharray=".18 .82"
          strokeWidth="4"
        />
        <circle
          cx="126"
          cy="126"
          r="119"
          pathLength="12"
          stroke="#d2eaff"
          strokeOpacity=".72"
          strokeDasharray=".03 .97"
          strokeWidth="7"
        />
        {metrics.map(({ key, color }, index) => {
          const radius = 102 - index * 25
          const value = progress[index]
          const fraction = Math.min(100, Math.max(0, value ?? 0))
          return (
            <g key={key} data-orbit={key} transform="rotate(-90,126,126)">
              <circle
                cx="126"
                cy="126"
                r={radius}
                pathLength="100"
                stroke={color}
                strokeWidth="18"
                strokeOpacity={value === null ? 0.19 : 0.26}
                strokeDasharray={value === null ? '1.65 .35' : undefined}
              />
              <circle
                className="goal-orbit-value"
                cx="126"
                cy="126"
                r={radius}
                pathLength="100"
                strokeWidth="18"
                strokeLinecap="round"
                stroke={`url(#${id + key})`}
                strokeDasharray="100 100"
                strokeDashoffset={100 - fraction}
                opacity={fraction > 0 ? 1 : 0}
              />
              <path
                d={`M${126 + radius} 121v10m-3.5-3.5 3.5 3.5 3.5-3.5`}
                stroke={fraction > 3 ? '#101d38' : color}
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {fraction > 4 && fraction < 96 && (
                <circle
                  className="orbit-end"
                  cx={126 + radius}
                  cy="126"
                  r="3.2"
                  fill="#fff"
                  style={{ '--orbit-angle': `${fraction * 3.6}deg` } as CSSProperties}
                />
              )}
              <circle
                cx="126"
                cy="126"
                r={radius}
                stroke="transparent"
                strokeWidth="25"
                pointerEvents="stroke"
              />
            </g>
          )
        })}
      </svg>
      <Orbit className="orbit-core" strokeWidth={1.6} />
      {metrics.map(({ key, label, color, icon: Icon }, i) => (
        <span key={key} className="orbit-core orbit-context" data-icon={key} style={{ color }}>
          <Icon strokeWidth={2} />
          <strong>{progress[i] == null ? label : `${progress[i]}%`}</strong>
        </span>
      ))}
    </div>
  )
}

// Every ring retains its own period. Moving one selector never changes the
// other goals, either calendar, or the independent annual receipts chart.
export const ReportGoals = memo(function ReportGoals({
  snapshot,
  totals
}: {
  snapshot: ReportSnapshot
  totals: (range: Parameters<typeof reportData>[5]) => ReturnType<typeof reportData>
}) {
  const periods = [useReportPeriod(), useReportPeriod(), useReportPeriod()]
  const rows = metrics.map((item, index) => {
    const period = periods[index]!
    const { selection, range } = period
    const data = totals(range)
    const key = item.key
    const value =
      key === 'papers'
        ? data.read.length
        : key === 'tasks'
          ? data.completed.length
          : data.checkinMinutes
    const target = key === 'checkinMinutes' ? workdayTarget(range, snapshot.absences) : null
    const goal =
      key === 'checkinMinutes' ? target!.minutes : snapshot.settings.goals[selection.period][key]
    const percent = goal > 0 ? Math.round((value / goal) * 1000) / 10 : null
    const unit = key === 'papers' ? '篇' : '项'
    const caption = target ? (
      target.known ? (
        <>
          目标 {formatDuration(goal)} ·{' '}
          <span className="goal-workdays">{target.days} 个工作日 × 12 小时</span>
          {target.deductionMinutes ? ` − 出差/休假 ${formatDuration(target.deductionMinutes)}` : ''}
        </>
      ) : (
        '该年份节假日资料未收录，目标待计算'
      )
    ) : goal ? (
      `目标 ${goal} ${unit}`
    ) : (
      '未设置目标'
    )
    return { ...item, period, value, goal, percent, unit, caption, days: data.days }
  })
  return (
    <section className="report-goals" id="report-goals" aria-label="周期目标进度">
      <GoalOrbits progress={rows.map((r) => r.percent)} />
      <div className="goal-ledger">
        {rows.map(
          ({ key, label, icon: Icon, period, value, goal, percent, unit, caption, days }) => {
            const peak = Math.max(1, ...days.map((day) => day[key]))
            return (
              <article key={key} className="report-goal" data-metric={key} aria-label={label}>
                <div className="goal-reading">
                  <h2>
                    <Icon size={17} aria-hidden="true" />
                    {label}
                  </h2>
                  <div className="report-goal-value">
                    <strong>
                      {key === 'checkinMinutes' ? (
                        formatDuration(value)
                      ) : (
                        <>
                          {value} <small>{unit}</small>
                        </>
                      )}
                    </strong>
                    <span
                      className="goal-percent"
                      role="img"
                      aria-label={
                        percent === null
                          ? label + '，暂无完成率'
                          : `${label}，${value} / ${goal}，${percent}%`
                      }
                    >
                      {percent === null ? null : `${percent}%`}
                    </span>
                    <div className="goal-target">{caption}</div>
                  </div>
                </div>
                <svg
                  className="goal-history"
                  viewBox="0 0 140 36"
                  role="img"
                  aria-label={label + '每日分布'}
                >
                  {days.map((day, i) => {
                    const width = 140 / days.length
                    const n = day[key]
                    const levels = n ? Math.max(1, Math.round((n * 8) / peak)) : 0
                    return (
                      <g key={day.date} transform={'translate(' + width * i + ' 0)'}>
                        <title>
                          {day.date} ·{' '}
                          {key === 'checkinMinutes' ? formatDuration(n) : n + ' ' + unit}
                        </title>
                        <rect width={width} height={36} fill="transparent" />
                        {Array.from({ length: 8 }, (_, level) => (
                          <rect
                            key={level}
                            className="history-dot"
                            x={width * 0.17}
                            y={32 - level * 4.4}
                            width={width * 0.66}
                            height="3"
                            rx="1.5"
                            fill="currentColor"
                            opacity={level < levels ? 1 : level === 0 ? 0.34 : 0.11}
                          />
                        ))}
                      </g>
                    )
                  })}
                </svg>
                <ReportPeriodPicker
                  label={label}
                  selection={period.selection}
                  onChange={period.setSelection}
                />
              </article>
            )
          }
        )}
      </div>
    </section>
  )
})
