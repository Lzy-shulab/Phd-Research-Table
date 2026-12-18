import { isInitialSubmission, isPreSubmission } from '../domain/submission-history'
import type { SubmissionProgress } from './cloud-sync'
import { daysUntil } from './submissions'

export const submissionGroups = {
  revision: '待返修',
  review: '审稿中',
  active: '跟进中',
  draft: '待投稿',
  ended: '已结束'
} as const
export type SubmissionGroup = keyof typeof submissionGroups
export type SubmissionSort = 'group' | 'deadline' | 'waiting' | 'updated' | 'submitted'
export type SubmissionFilter = 'all' | 'open' | 'revision' | 'ended'

// Grouping is a reading aid. Only the author can end a submission, and publisher
// labels and stage order always come from the original record.
export function submissionGroup(item: SubmissionProgress): SubmissionGroup {
  if (item.ended) return 'ended'
  const status = item.stages.at(-1)?.name.trim() ?? ''
  if (
    !item.revisionCompleted &&
    (item.revisionDueDate ||
      /^(?:(?:major|minor) revisions?(?: required| requested)?|revision(?: required| requested)?|revise(?: and resubmit)?|revisions? needed|大修|小修|返修|待返修|修改中|退修|修改后重投)$/i.test(
        status
      ))
  )
    return 'revision'
  if (!status || isPreSubmission(status)) return 'draft'
  if (
    /^(?:under (?:peer |external )?review|peer review(?: in progress)?|in review|re-?review|reviews? in progress|awaiting reviewer scores|外审中?|审稿中?|同行评审中?|复审中?|送审|已送审)$/i.test(
      status
    )
  )
    return 'review'
  return 'active'
}

export function submissionMatches(item: SubmissionProgress, filter: SubmissionFilter) {
  if (filter === 'revision') return submissionGroup(item) === 'revision'
  return filter === 'all' || (filter === 'ended' ? item.ended : !item.ended)
}

export function matchesSubmissionQuery(item: SubmissionProgress, query: string) {
  const needle = query.trim().toLowerCase()
  return (
    !needle ||
    [item.title, item.journal, item.manuscriptId, ...item.stages.map((stage) => stage.name)].some(
      (value) => value.toLowerCase().includes(needle)
    )
  )
}

export function activeDeadline(item: SubmissionProgress) {
  return item.ended || item.revisionCompleted ? null : item.revisionDueDate
}

export function submissionDate(date: string, today: string) {
  const year = date.slice(0, 4)
  return (
    (year === today.slice(0, 4) ? '' : year + '年') +
    Number(date.slice(5, 7)) +
    '月' +
    Number(date.slice(8, 10)) +
    '日'
  )
}

export function submissionTiming(item: SubmissionProgress, today: string) {
  const first = item.stages[0]
  const submitted = item.stages.find((stage) => isInitialSubmission(stage.name))
  const start = submitted ?? first
  const current = item.stages.at(-1)
  const age = current && !item.ended ? daysUntil(today, current.occurredOn) : null
  const elapsed =
    start && current ? daysUntil(item.ended ? current.occurredOn : today, start.occurredOn) : null
  const deadline = activeDeadline(item)
  const days = deadline ? daysUntil(deadline, today) : null
  const dueText =
    days === null
      ? ''
      : days < 0
        ? `已逾期 ${-days} 天`
        : days === 0
          ? '今天截止'
          : `还剩 ${days} 天`
  const ageText = !current
    ? ''
    : age === null
      ? submissionDate(current.occurredOn, today)
      : age < 0
        ? `${-age} 天后`
        : age === 0
          ? '今天更新'
          : `已 ${age} 天`
  const totalText =
    elapsed === null
      ? ''
      : elapsed < 0
        ? ''
        : !submitted
          ? `已记录 ${elapsed} 天`
          : item.ended
            ? `历时 ${elapsed} 天`
            : elapsed
              ? `已投 ${elapsed} 天`
              : '今天投稿'
  return {
    current,
    start,
    startLabel: submitted ? '首次投稿' : '首条记录',
    age,
    ageText,
    totalText,
    deadline,
    days,
    dueText
  }
}

type Sortable = SubmissionProgress & { updatedAt?: string }
const latest = (item: Sortable) => item.stages.at(-1)?.occurredOn ?? ''
const updated = (item: Sortable) => item.updatedAt ?? latest(item)
const submitted = (item: Sortable) =>
  item.stages.find((s) => isInitialSubmission(s.name))?.occurredOn ?? ''
const waiting = (item: Sortable) => (!item.ended && latest(item)) || '9999'
const deadline = (item: Sortable) => activeDeadline(item) ?? '9999'

export function sortSubmissions<T extends Sortable>(records: T[], sort: SubmissionSort) {
  return [...records].sort((a, b) => {
    if (sort === 'group' || sort === 'deadline') {
      const gap = deadline(a).localeCompare(deadline(b))
      if (gap) return gap
    }
    if (
      sort === 'waiting' ||
      (sort === 'group' && submissionGroup(a) === 'review' && submissionGroup(b) === 'review')
    ) {
      const gap = waiting(a).localeCompare(waiting(b))
      if (gap) return gap
    }
    if (sort === 'submitted') {
      const gap = submitted(b).localeCompare(submitted(a))
      if (gap) return gap
    }
    return updated(b).localeCompare(updated(a)) || b.createdAt.localeCompare(a.createdAt)
  })
}

export function groupSubmissions<T extends Sortable>(records: T[], sort: SubmissionSort) {
  if (sort !== 'group')
    return [{ key: 'all' as const, label: '', records: sortSubmissions(records, sort) }]
  const groups = new Map<SubmissionGroup, T[]>()
  for (const item of records) {
    const key = submissionGroup(item)
    const bucket = groups.get(key) ?? []
    bucket.push(item)
    groups.set(key, bucket)
  }
  return (Object.keys(submissionGroups) as SubmissionGroup[]).flatMap((key) => {
    const items = groups.get(key)
    return items
      ? [{ key, label: submissionGroups[key], records: sortSubmissions(items, sort) }]
      : []
  })
}
