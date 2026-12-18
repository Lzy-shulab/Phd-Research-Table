import type { Submission } from '../shared/types'
import { DomainError } from './errors'
import {
  datedHistory,
  publisherDay as editorialDate,
  type HistoryConnection
} from './submission-history'

export type Target = Pick<Submission, 'manuscriptId' | 'journal' | 'title'>
type Step = { date: string; status: string }
export type DashboardEntry = Target & { status: string; current: Step[]; history?: Step[] }

const clean = (value: string) => value.replace(/\s+/g, ' ').trim()
const normalized = (value: string) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '')

// The portal also displays a separate payment history. Keep the manuscript
// steps of the single matching article and verify the headline independently.
export function matchTaylorStatus(entries: DashboardEntry[], target: Target): HistoryConnection {
  const id = clean(target.manuscriptId).toLowerCase()
  const samePaper = (entry: Target) =>
    normalized(entry.journal) === normalized(target.journal) &&
    normalized(entry.title) === normalized(target.title) &&
    !!normalized(entry.title)
  const matches = entries.filter((entry) =>
    id ? clean(entry.manuscriptId).toLowerCase() === id : samePaper(entry)
  )
  if (!matches.length)
    throw new DomainError(
      'NOT_FOUND',
      'Taylor & Francis 后台未找到该稿件，请核对投稿账号、稿号与标题。'
    )
  const entry = matches[0]!
  if (matches.length !== 1 || !samePaper(entry))
    throw new DomainError(
      'VALIDATION',
      '稿号、标题与期刊未能唯一匹配。请核对网站资料后再查询，原有进度已保留。'
    )
  const status = clean(entry.status)
  const history = datedHistory(
    (entry.history ?? []).flatMap((item) => {
      const occurredOn = editorialDate(item.date)
      return occurredOn ? [{ name: item.status, occurredOn }] : []
    })
  )
  const step = entry.current.find((item) => normalized(item.status) === normalized(status))
  // Taylor may print a separate current marker immediately after the same
  // completed status. A return to that status after any other event is real.
  if (step && history.length >= 2) {
    const currentDate = editorialDate(step.date)
    const duplicateMarker = history
      .slice(-2)
      .every(
        (row) => row.occurredOn === currentDate && normalized(row.name) === normalized(step.status)
      )
    if (duplicateMarker) history.pop()
  }
  // A decision can leave a dated, completed timeline without an active marker.
  // Its final row still needs to agree with the manuscript's own headline.
  const last = history.at(-1)
  const statusDate = step
    ? editorialDate(step.date)
    : !entry.current.length && last && normalized(last.name) === normalized(status)
      ? last.occurredOn
      : null
  if (!status || status.length > 160 || !statusDate || entry.current.length > 1)
    throw new DomainError(
      'UNAVAILABLE',
      '已找到稿件，但当前阶段与状态日期不完整。请打开投稿网站查看。'
    )
  return { status, statusDate, ...(history.length ? { history } : {}) }
}
