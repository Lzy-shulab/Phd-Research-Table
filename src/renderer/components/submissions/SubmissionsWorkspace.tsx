import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowDownWideNarrow,
  Bell,
  CalendarClock,
  Columns3,
  List,
  Plus,
  Search,
  Send,
  Sparkles,
  X
} from 'lucide-react'
import type { Submission } from '../../../shared/types'
import { localDay } from '../../../shared/arxiv'
import { revisionReminder } from '../../../shared/submissions'
import {
  groupSubmissions,
  matchesSubmissionQuery,
  submissionMatches,
  submissionTiming,
  type SubmissionSort
} from '../../../shared/submission-tracker'
import { useSubmissions, type SubmissionScope } from '../../stores/submissions'
import { useWorkbench } from '../../stores/workbench'
import { submissionStageColor } from '../../lib/submission-color'
import { useRecordRequest } from '../../hooks/use-record-request'
import { useClock } from '../../hooks/use-clock'
import { DeskCompanion } from '../art/DeskCompanion'
import { SegmentedControl } from '../ui/SegmentedControl'
import { Button } from '../ui/button'
import { SubmissionDialog, type SubmissionSection } from './SubmissionDialog'
import { SubmissionDetail } from './SubmissionDetail'

const sorts = {
  group: '按进度分组',
  deadline: '返修截止日期',
  waiting: '等待最久',
  updated: '最近更新',
  submitted: '最近投稿'
} as const

function inScope(item: Submission, scope: SubmissionScope, today: string) {
  if (scope === 'due') return !!revisionReminder(item, today)
  if (scope === 'all' || scope === 'open' || scope === 'revision' || scope === 'ended')
    return submissionMatches(item, scope)
  return (item.currentStage || '暂无状态') === scope.slice(6)
}

function RecordRow({
  item,
  today,
  selected,
  choose
}: {
  item: Submission
  today: string
  selected: boolean
  choose: () => void
}) {
  const { ageText, deadline, days, dueText } = submissionTiming(item, today)
  const done = item.reviewItems.filter((review) => review.completed).length
  return (
    <button
      type="button"
      className="submission-record"
      aria-current={selected ? 'true' : undefined}
      data-id={item.id}
      aria-label={'查看投稿 ' + item.title + ' · ' + item.journal}
      onClick={choose}
      title={item.title + '\n' + item.journal}
    >
      <span className="record-title">{item.title}</span>
      <span className="record-venue">{item.journal}</span>
      <span className="record-stage">
        <i style={{ background: submissionStageColor(item.currentStage) }} />
        <span>{item.currentStage || '暂无状态'}</span>
        {ageText && <small>{ageText}</small>}
      </span>
      {(deadline || item.reviewItems.length > 0) && (
        <span className="record-followup">
          {deadline && (
            <span data-late={days! < 0} title={deadline}>
              <CalendarClock size={14} />
              {dueText}
            </span>
          )}
          {!!item.reviewItems.length && (
            <span>
              返修 {done}/{item.reviewItems.length}
            </span>
          )}
        </span>
      )}
    </button>
  )
}

type EditRequest = { item?: Submission; section: SubmissionSection; reviewId?: string }

export function SubmissionsWorkspace() {
  const state = useSubmissions()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SubmissionSort>('group')
  const [view, setView] = useState<'list' | 'board'>('list')
  const [editing, setEditing] = useState<EditRequest | null>(null)
  const [selectedId, select] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const today = localDay(useClock('day'))
  const reminders = state.submissions.filter((item) => revisionReminder(item, today))
  const needle = query.trim().toLowerCase()
  const filtered = state.submissions.filter(
    (item) =>
      inScope(item, state.scope, today) &&
      (matchesSubmissionQuery(item, needle) ||
        item.notes.toLowerCase().includes(needle) ||
        item.reviewItems.some((review) =>
          [review.content, review.reviewer, review.response ?? ''].some((value) =>
            value.toLowerCase().includes(needle)
          )
        ))
  )
  const board = view === 'board'
  const groups = groupSubmissions(filtered, board ? 'group' : sort)
  const selected = filtered.find((item) => item.id === selectedId) ?? groups[0]?.records[0]
  const showAll = () => {
    setQuery('')
    state.setScope('all')
  }
  const reveal = (id: string) => {
    showAll()
    select(id)
    setView('list')
  }
  useRecordRequest('submissions', (request) => {
    if (request.section !== 'submissions') return
    const { id, reviewId } = request
    reveal(id)
    const item = state.submissions.find((record) => record.id === id)
    if (item) setEditing({ item, section: reviewId ? 'reviews' : 'info', reviewId })
  })
  useLayoutEffect(() => {
    const current = list.current?.querySelector<HTMLElement>('[aria-current="true"]')
    current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [selected?.id, sort, board, state.scope])

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (board || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('.submission-record')
    )
    const index = rows.indexOf(event.target as HTMLButtonElement)
    if (index === -1) return
    event.preventDefault()
    const target =
      event.key === 'Home'
        ? rows[0]
        : event.key === 'End'
          ? rows.at(-1)
          : rows[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (target) {
      target.focus()
      select(target.dataset.id!)
    }
  }
  const create = () => setEditing({ section: 'info' })
  const [reading, setReading] = useState(false)
  const readPage = async () => {
    if (reading) return
    setReading(true)
    try {
      const result = await window.workbench.recognizeSubmission()
      if (!result.ok) useWorkbench.getState().notify(result.error.message)
      else if (result.data) {
        await state.load()
        reveal(result.data.id)
        useWorkbench.getState().notify('已导入稿件和 ' + result.data.added + ' 条进度', 'info')
      }
    } finally {
      setReading(false)
    }
  }
  const filteredLabel =
    state.scope === 'due'
      ? '临近截止或逾期'
      : state.scope === 'all'
        ? ''
        : state.scope === 'revision'
          ? '待返修'
          : state.scope === 'open'
            ? '进行中'
            : state.scope === 'ended'
              ? '已结束'
              : state.scope.slice(6)

  return (
    <main className="submissions-workspace">
      <header className="workspace-header">
        <div className="heading-line">
          <h1>论文投稿</h1>
        </div>
        <DeskCompanion section="submissions" />
        <div className="submission-toolbar">
          <label className="submission-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="搜索投稿记录"
              placeholder="搜索投稿"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button type="button" aria-label="清除投稿搜索" onClick={() => setQuery('')}>
                <X size={15} />
              </button>
            )}
          </label>
          <SegmentedControl value={view} label="投稿视图">
            <button type="button" aria-pressed={!board} onClick={() => setView('list')}>
              <List size={16} />
              列表
            </button>
            <button type="button" aria-pressed={board} onClick={() => setView('board')}>
              <Columns3 size={16} />
              看板
            </button>
          </SegmentedControl>
          <Button
            disabled={reading}
            onClick={() => void readPage()}
            className="journal-create"
            title="从期刊网页识别投稿信息和完整历史"
          >
            <Sparkles size={16} />
            {reading ? '识别中…' : 'AI 识别'}
          </Button>
          <Button variant="primary" onClick={create}>
            <Plus size={16} />
            新增投稿
          </Button>
        </div>
      </header>
      <div className="submissions-body">
        {state.error || !state.loaded ? (
          state.error ? (
            <div className="field-error" role="alert">
              {state.error}
              <Button onClick={() => void state.load()}>重试</Button>
            </div>
          ) : (
            <div className="empty-state">正在读取投稿记录…</div>
          )
        ) : (
          <>
            {(filteredLabel || reminders.length > 0 || state.notificationError) && (
              <div className="submission-active-filters">
                {filteredLabel && (
                  <button onClick={() => state.setScope('all')} title="清除筛选">
                    <span>{filteredLabel}</span>
                    <X size={14} />
                  </button>
                )}
                {reminders.length > 0 && state.scope !== 'due' && (
                  <button
                    className="deadline-filter"
                    onClick={() => {
                      setQuery('')
                      state.setScope('due')
                      setSort('deadline')
                    }}
                  >
                    <Bell size={14} />
                    {reminders.length} 项返修临近截止或已逾期
                  </button>
                )}
                {state.notificationError && (
                  <span className="field-error" role="status">
                    {state.notificationError}
                  </span>
                )}
                {!state.notificationsSupported && reminders.length > 0 && (
                  <span>当前系统通知不可用</span>
                )}
              </div>
            )}
            {selected ? (
              <div className="submission-split" data-view={view}>
                <section className="submission-index" aria-label="稿件列表">
                  {!board && (
                    <div className="submission-index-head">
                      <label>
                        <ArrowDownWideNarrow size={15} aria-hidden="true" />
                        <select
                          aria-label="投稿记录排序"
                          value={sort}
                          onChange={(e) => setSort(e.target.value as SubmissionSort)}
                        >
                          {Object.entries(sorts).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span>{filtered.length} 篇</span>
                    </div>
                  )}
                  <div className="submission-groups" ref={list} onKeyDown={navigate}>
                    {groups.map((group) => (
                      <section key={group.key} className="submission-group" data-group={group.key}>
                        {group.label && (
                          <h2>
                            {group.label}
                            <span>{group.records.length}</span>
                          </h2>
                        )}
                        {group.records.map((item) => (
                          <RecordRow
                            key={item.id}
                            item={item}
                            today={today}
                            selected={item.id === selected.id && !board}
                            choose={() => {
                              select(item.id)
                              setView('list')
                            }}
                          />
                        ))}
                      </section>
                    ))}
                  </div>
                </section>
                {!board && (
                  <SubmissionDetail
                    key={selected.id}
                    item={selected}
                    today={today}
                    reveal={reveal}
                    edit={(section, reviewId) => setEditing({ item: selected, section, reviewId })}
                  />
                )}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <Send size={27} strokeWidth={1.4} />
                </div>
                <h2>
                  {state.submissions.length ? '没有匹配的投稿记录' : '从一篇正在投稿的论文开始'}
                </h2>
                {state.submissions.length ? (
                  <Button onClick={showAll}>清除搜索和筛选</Button>
                ) : (
                  <Button onClick={create}>
                    <Plus size={15} />
                    新增投稿
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {editing && (
        <SubmissionDialog
          submission={editing.item}
          initialSection={editing.section}
          reviewId={editing.reviewId}
          onSaved={(item) => {
            if (!editing.item || !inScope(item, state.scope, today) || needle) reveal(item.id)
            else select(item.id)
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  )
}
