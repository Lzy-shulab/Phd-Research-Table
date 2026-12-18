import { useEffect, useRef, useState } from 'react'
import {
  MagnifyingGlass,
  X,
  ArrowsDownUp,
  Desktop,
  Globe,
  CaretDown,
  CheckCircle,
  Circle,
  CalendarBlank,
  PencilSimple,
  Plus,
  PaperPlaneTilt
} from '@phosphor-icons/react'
import type { SubmissionProgress } from '../shared/cloud-sync'
import { localDay } from '../shared/arxiv'
import { daysUntil } from '../shared/submissions'
import type { Task } from '../shared/types'
import { useClock } from '../renderer/hooks/use-clock'
import {
  groupSubmissions,
  matchesSubmissionQuery,
  submissionDate,
  submissionMatches,
  submissionTiming,
  type SubmissionFilter,
  type SubmissionSort
} from '../shared/submission-tracker'
import { SubmissionEditor, type ProgressEdit } from './SubmissionEditor'
import { mobile } from './controller'
import { supportsPhoneLookup } from './taylor'
import { ErrorMessage, formError } from './ui'

function JournalPull({ paper, add }: { paper: SubmissionProgress; add: () => void }) {
  const direct = !!paper.manuscriptId.trim() && supportsPhoneLookup(paper)
  const request = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState<'phone' | 'desktop' | null>(null)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState(false)
  useEffect(() => () => request.current?.abort(), [])
  async function refresh(mode: 'phone' | 'desktop') {
    if (request.current) {
      if (busy === 'desktop') request.current.abort()
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(mode)
    setFailure(false)
    try {
      const result =
        mode === 'phone'
          ? await mobile.readOnPhone(paper, setMessage, async () => {
              if (controller.signal.aborted) return ''
              setBusy('desktop')
              setMessage('手机未读到完整进度，正在请电脑查询…')
              return mobile.pullJournal(paper.id, controller.signal, setMessage)
            })
          : await mobile.pullJournal(paper.id, controller.signal, setMessage)
      setMessage(result || '已停止等待，稍后可点更新查看进度。')
    } catch (e) {
      setMessage(formError(e))
      setFailure(true)
    } finally {
      request.current = null
      setBusy(null)
    }
  }
  return (
    <div className="journal-pull" data-direct={direct}>
      <div className="journal-actions">
        <button type="button" className="journal-button journal-add" onClick={add}>
          <Plus size={17} weight="bold" />
          更新进度
        </button>
        {direct && (
          <button
            type="button"
            className={`journal-button ${busy === 'phone' ? 'syncing' : ''}`}
            disabled={!!busy}
            onClick={() => void refresh('phone')}
          >
            <Globe size={17} />
            {busy === 'phone' ? '读取中…' : '同步期刊'}
          </button>
        )}
        <button
          type="button"
          className={`journal-button ${busy === 'desktop' ? 'syncing' : ''}`}
          disabled={busy === 'phone'}
          onClick={() => void refresh('desktop')}
        >
          {direct ? <Desktop size={17} /> : <Globe size={17} />}
          {busy === 'desktop' ? '停止等待' : direct ? '通过电脑' : '同步期刊'}
        </button>
      </div>
      <p role="status" data-failure={failure}>
        {message ||
          (direct
            ? '优先从官网读取，无法识别时自动请电脑查询。'
            : '由同账号的电脑查询。首次使用会在电脑上打开识别窗口。')}
      </p>
    </div>
  )
}

function RevisionTasks({ tasks }: { tasks: Task[] }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const count = tasks.filter((t) => t.status === 'completed').length
  const toggle = async (task: Task) => {
    setBusy(true)
    setError('')
    try {
      await mobile.toggleTask(task)
    } catch (failure) {
      setError(formError(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="paper-tasks">
      <h2>
        关联任务{' '}
        <small>
          {count}/{tasks.length} 已完成
        </small>
      </h2>
      <progress value={count} max={tasks.length} aria-label="关联任务进度" />
      {tasks.map((task) => (
        <button
          key={task.id}
          type="button"
          role="checkbox"
          aria-checked={task.status === 'completed'}
          disabled={busy}
          onClick={() => void toggle(task)}
        >
          {task.status === 'completed' ? (
            <CheckCircle size={23} weight="fill" />
          ) : (
            <Circle size={23} />
          )}
          <span>{task.title}</span>
        </button>
      ))}
      <ErrorMessage error={error} />
    </section>
  )
}

function SubmissionCard({
  item,
  tasks,
  today,
  expanded,
  toggle,
  edit
}: {
  item: SubmissionProgress
  tasks: Task[]
  today: string
  expanded: boolean
  toggle: () => void
  edit: (action: ProgressEdit) => void
}) {
  const { current, start, startLabel, ageText, totalText, deadline, days, dueText } =
    submissionTiming(item, today)
  const [oldestFirst, setOldestFirst] = useState(true)
  const sequence = oldestFirst ? item.stages : [...item.stages].reverse()
  return (
    <article className="manuscript" data-open={expanded} data-ended={item.ended}>
      <button
        type="button"
        className="manuscript-heading"
        onClick={toggle}
        aria-expanded={expanded}
        aria-controls={'route-' + item.id}
        aria-label={(expanded ? '收起' : '展开') + '投稿 ' + item.title}
      >
        <span className="paper-line">
          <span className="paper-name">{item.title}</span>
          <CaretDown size={17} weight="bold" className="fold-arrow" />
        </span>
        <span className="venue">{item.journal}</span>
        <span className="paper-snapshot">
          <span className="paper-now">
            {item.ended ? <CheckCircle weight="fill" size={16} /> : <i />}
            <span>{current?.name || '暂无进度'}</span>
          </span>
          {ageText && (!totalText || item.stages.length > 1) && (
            <span className="paper-age">{ageText}</span>
          )}
          {totalText && <span className="paper-elapsed">{totalText}</span>}
        </span>
        {deadline ? (
          <span className="paper-due" data-overdue={days! < 0}>
            <CalendarBlank size={16} />
            <span>{submissionDate(deadline, today)} 返修截止</span>
            <strong>{dueText}</strong>
          </span>
        ) : (
          item.revisionCompleted && (
            <span className="paper-done">
              <CheckCircle size={16} />
              返修已完成
            </span>
          )
        )}
      </button>
      <div id={'route-' + item.id} hidden={!expanded} className="paper-route">
        {expanded && (
          <>
            <button
              className="manuscript-info"
              onClick={() => edit({ kind: 'details', original: item })}
              aria-label="编辑投稿信息"
            >
              <span>
                {start && (
                  <span>
                    {startLabel} {start.occurredOn.replaceAll('-', '.')}
                  </span>
                )}
                {item.manuscriptId && <span>稿号 {item.manuscriptId}</span>}
                {!item.manuscriptId && !start && <span>投稿信息与返修截止日</span>}
              </span>
              <PencilSimple size={17} />
            </button>
            <JournalPull paper={item} add={() => edit({ kind: 'stage', original: item })} />
            {tasks.length > 0 && <RevisionTasks tasks={tasks} />}
            <div className="route-heading">
              <h2>
                投稿进度 <small>{item.stages.length} 条</small>
              </h2>
              {item.stages.length > 1 && (
                <button
                  className="route-order"
                  type="button"
                  onClick={() => setOldestFirst((value) => !value)}
                >
                  <ArrowsDownUp size={15} />
                  {oldestFirst ? '从投稿开始' : '最新在前'}
                </button>
              )}
            </div>
            {current ? (
              <ol className="stage-rail" aria-label="投稿时间线">
                {sequence.map((stage, index) => {
                  const next = sequence[oldestFirst ? index + 1 : index - 1]
                  const duration = next ? daysUntil(next.occurredOn, stage.occurredOn) : null
                  return (
                    <li key={stage.id} aria-current={stage.id === current.id ? 'step' : undefined}>
                      <button
                        aria-label={'编辑进度 ' + stage.name + ' ' + stage.occurredOn}
                        onClick={() => edit({ kind: 'stage', original: item, stage })}
                      >
                        <span className="route-dot" aria-hidden="true">
                          <i />
                        </span>
                        <span className="route-body">
                          <span className="stage-name">{stage.name}</span>
                          <span className="stage-time">
                            <time dateTime={stage.occurredOn}>
                              {stage.occurredOn.replaceAll('-', '.')}
                            </time>
                            {duration !== null && (
                              <small>
                                {duration === 0 ? '同日进入下一步' : duration + ' 天后进入下一步'}
                              </small>
                            )}
                          </span>
                        </span>
                        {stage.id === current.id && (
                          <span className="current-label">{item.ended ? '最终' : '当前'}</span>
                        )}
                        <PencilSimple className="stage-edit" size={16} />
                      </button>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className="route-blank">还没有进度，点「更新进度」记录第一个状态。</p>
            )}
          </>
        )}
      </div>
    </article>
  )
}

const filters = [
  ['open', '进行中'],
  ['revision', '待返修'],
  ['ended', '已结束']
] as const

export function SubmissionsPage({
  entries,
  tasks
}: {
  entries: SubmissionProgress[]
  tasks: Task[]
}) {
  const [filter, setFilter] = useState<SubmissionFilter>('open')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SubmissionSort>('group')
  const [open, setOpen] = useState<string | null>(null)
  const [editor, edit] = useState<ProgressEdit | null>(null)
  const today = localDay(useClock('day'))
  const visible = entries.filter(
    (item) => submissionMatches(item, filter) && matchesSubmissionQuery(item, query)
  )
  const groups = groupSubmissions(visible, sort)
  const linked = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!task.linkedSubmissionId) continue
    const group = linked.get(task.linkedSubmissionId) ?? []
    group.push(task)
    linked.set(task.linkedSubmissionId, group)
  }
  const expand = (next: string | null) => {
    setOpen(next)
    if (!next) return
    requestAnimationFrame(() => {
      const article = document.getElementById('route-' + next)?.parentElement
      const viewport = article?.closest('.mobile-scroll')?.getBoundingClientRect()
      if (!article || !viewport) return
      const rect = article.getBoundingClientRect()
      if (rect.top < viewport.top || rect.bottom > viewport.bottom) {
        article.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth'
        })
      }
    })
  }
  return (
    <>
      <div className="submissions-toolbar">
        <div className="manuscript-search">
          <MagnifyingGlass size={19} aria-hidden="true" />
          <input
            aria-label="搜索投稿"
            placeholder="论文、期刊或稿号"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(null)
            }}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="清除投稿搜索">
              <X size={18} />
            </button>
          )}
        </div>
        <button
          className="button primary"
          onClick={() => edit({ kind: 'details', original: null })}
        >
          <Plus size={17} weight="bold" />
          新投稿
        </button>
      </div>
      <div className="paper-filters">
        <div role="group" aria-label="投稿筛选">
          {filters.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key)
                setOpen(null)
              }}
            >
              {label} <span>{entries.filter((item) => submissionMatches(item, key)).length}</span>
            </button>
          ))}
        </div>
        <label className="paper-sort" data-active={sort !== 'group'}>
          <ArrowsDownUp size={19} weight="bold" />
          <select
            aria-label="投稿排序"
            value={sort}
            onChange={(e) => setSort(e.target.value as SubmissionSort)}
          >
            <option value="group">按进度分组</option>
            <option value="deadline">返修截止最早</option>
            <option value="waiting">等待最久</option>
            <option value="updated">最新进展</option>
            <option value="submitted">最近投稿</option>
          </select>
        </label>
      </div>
      <div className="submission-cards">
        {/* Keep each card mounted when a journal query moves it to another group. */}
        {groups.flatMap((group) => [
          group.label && filter === 'open' && (
            <h2 key={'heading-' + group.key} className="manuscript-group" data-group={group.key}>
              {group.label}
              <span>{group.records.length}</span>
            </h2>
          ),
          ...group.records.map((item) => (
            <SubmissionCard
              key={item.id}
              item={item}
              today={today}
              tasks={linked.get(item.id) ?? []}
              expanded={item.id === open}
              toggle={() => expand(item.id === open ? null : item.id)}
              edit={edit}
            />
          ))
        ])}
      </div>
      {!visible.length && (
        <div className="empty-state submission-blank">
          <PaperPlaneTilt aria-hidden size={36} weight="duotone" />
          {query.trim() ? (
            <>
              <h2>当前分组没有匹配的稿件</h2>
              <button className="inline-link" onClick={() => setQuery('')}>
                清除搜索
              </button>
            </>
          ) : filter === 'revision' ? (
            <>
              <h2>暂无待返修的稿件</h2>
              <p>有返修要求或截止日的稿件会列在这里。</p>
            </>
          ) : filter === 'ended' ? (
            <>
              <h2>还没有结束的投稿</h2>
              <p>在投稿信息中勾选「已结束」后，记录会移到这里。</p>
            </>
          ) : (
            <>
              <h2>暂无进行中的投稿</h2>
              <p>点右上角「更新」读取电脑的投稿，或点「新投稿」记录一篇论文。</p>
            </>
          )}
        </div>
      )}
      {editor && (
        <SubmissionEditor
          action={editor}
          close={() => edit(null)}
          saved={(next) => {
            if (!submissionMatches(next, filter)) setFilter(next.ended ? 'ended' : 'open')
            if (!matchesSubmissionQuery(next, query)) setQuery('')
            edit(null)
            expand(next.id)
          }}
        />
      )}
    </>
  )
}
