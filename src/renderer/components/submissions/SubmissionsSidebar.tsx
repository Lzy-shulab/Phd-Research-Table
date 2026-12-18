import { motion } from 'motion/react'
import { Archive, CalendarClock, Layers3, Send } from 'lucide-react'
import { useSubmissions, type SubmissionScope } from '../../stores/submissions'
import { submissionStageColor } from '../../lib/submission-color'
import { useClock } from '../../hooks/use-clock'
import { localDay } from '../../../shared/arxiv'
import { activeDeadline, submissionMatches } from '../../../shared/submission-tracker'
import { cn } from '../../lib/utils'

export function SubmissionsSidebar() {
  const { scope, setScope, submissions } = useSubmissions()
  const month = localDay(useClock('day')).slice(0, 7)
  const stages = new Map<string, number>()
  for (const item of submissions) {
    const label = item.currentStage || '暂无状态'
    stages.set(label, (stages.get(label) ?? 0) + 1)
  }
  const filters = [
    ['all', '全部投稿记录', Layers3],
    ['open', '进行中', Send],
    ['revision', '待返修', CalendarClock],
    ['ended', '已结束', Archive]
  ] as const
  const stats = [
    ['累计投稿', submissions.filter((item) => item.stages.length).length],
    [
      '本月进展',
      submissions.filter((item) => item.stages.some((stage) => stage.occurredOn.startsWith(month)))
        .length
    ],
    ['返修截止', submissions.filter(activeDeadline).length],
    ['阶段记录', submissions.reduce((total, item) => total + item.stages.length, 0)]
  ] as const
  const link = (id: SubmissionScope, label: string, count: number, icon: React.ReactNode) => (
    <button
      key={id}
      type="button"
      className={cn('sidebar-link', scope === id && 'selected')}
      aria-current={scope === id ? 'page' : undefined}
      onClick={() => setScope(id)}
      title={label}
    >
      {scope === id && (
        <motion.span className="nav-selection" layoutId="submission-scope" aria-hidden="true" />
      )}
      {icon}
      <span>{label}</span>
      <small className="nav-count">{count}</small>
    </button>
  )
  return (
    <>
      <nav className="planner-nav" aria-label="投稿范围">
        {filters.map(([key, label, Icon]) =>
          link(
            key,
            label,
            submissions.filter((item) => submissionMatches(item, key)).length,
            <Icon size={17} />
          )
        )}
      </nav>
      {stages.size > 0 && (
        <>
          <p className="sidebar-section-label">当前状态</p>
          <nav className="planner-nav submission-scope" aria-label="当前投稿状态筛选">
            {[...stages].map(([label, count]) =>
              link(
                `stage:${label}`,
                label,
                count,
                <i aria-hidden="true" style={{ background: submissionStageColor(label) }} />
              )
            )}
          </nav>
          <p className="sidebar-section-label">投稿概览</p>
          <dl className="submission-totals" aria-label="投稿概览">
            {stats.map(([label, value]) => (
              <div
                key={label}
                data-testid={`stat-${label}`}
                title={label === '累计投稿' ? '统计有状态记录的稿件' : undefined}
              >
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </>
  )
}
