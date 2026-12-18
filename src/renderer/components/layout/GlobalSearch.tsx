import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from 'lucide-react'
import { matchesSubmissionQuery } from '../../../shared/submission-tracker'
import { useWorkbench } from '../../stores/workbench'
import { useLibrary } from '../../stores/library'
import { useSubmissions } from '../../stores/submissions'
import { Dialog } from '../ui/dialog'
import { WorkspaceGlyph } from '../ui/WorkspaceGlyph'
import { openPaperLink } from '../../hooks/use-record-request'

type SearchResult = {
  id: string
  type: 'task' | 'paper' | 'publication' | 'submission'
  title: string
  detail: string
  reviewId?: string
}

const labels = { task: '任务', paper: '文献', publication: '成果', submission: '投稿' }
const scopes = ['all', 'task', 'paper', 'publication', 'submission'] as const
type SearchScope = (typeof scopes)[number]
const sections = {
  task: 'planner',
  paper: 'literature',
  publication: 'outputs',
  submission: 'submissions'
} as const

function highlight(text: string, needle: string) {
  const start = text.toLocaleLowerCase().indexOf(needle)
  if (start < 0 || !needle) return text
  const end = start + needle.length
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  )
}

export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState<SearchScope>('all')
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const tasks = useWorkbench((state) => state.tasks)
  const projects = useWorkbench((state) => state.projects)
  const papers = useLibrary((state) => state.papers)
  const submissions = useSubmissions((state) => state.submissions)
  useEffect(() => {
    const show = () => {
      setScope('all')
      setQuery('')
      setActiveIndex(0)
      setOpen(true)
      input.current?.focus({ preventScroll: true })
    }
    window.addEventListener('workbench:command-palette-request', show)
    return () => window.removeEventListener('workbench:command-palette-request', show)
  }, [])
  const needle = open ? query.trim().toLocaleLowerCase() : ''
  const matches = useMemo<SearchResult[]>(() => {
    if (!needle) return []
    const includes = (value: string) => value.toLocaleLowerCase().includes(needle)
    return [
      ...tasks
        .filter((task) => includes(`${task.title} ${task.description} ${task.milestone}`))
        .map((task) => ({
          id: task.id,
          type: 'task' as const,
          title: task.title,
          detail: projects.find((project) => project.id === task.projectId)?.name ?? '未归属项目'
        })),
      ...papers
        .filter((paper) =>
          includes(`${paper.title} ${paper.authors} ${paper.journal} ${paper.doi} ${paper.notes}`)
        )
        .map((paper) => ({
          id: paper.id,
          type: paper.collection === 'publication' ? ('publication' as const) : ('paper' as const),
          title: paper.title,
          detail: [paper.authors, paper.year || paper.publishedDate, paper.journal]
            .filter(Boolean)
            .join(' · ')
        })),
      ...submissions.flatMap((item) => {
        const found = matchesSubmissionQuery(item, needle)
        const review =
          !found &&
          item.reviewItems.find((entry) =>
            [entry.content, entry.response ?? '', entry.reviewer].some(includes)
          )
        if (!found && !review && !includes(item.notes)) return []
        const excerpt = (value: string) => {
          const start = Math.max(0, value.toLocaleLowerCase().indexOf(needle) - 14)
          return (start ? '…' : '') + value.slice(start, start + 110)
        }
        const stage = item.stages.find((entry) => includes(entry.name))
        const detail = review
          ? [
              review.reviewer || '审稿意见',
              excerpt(
                review.response && includes(review.response) ? review.response : review.content
              )
            ]
          : found
            ? [item.manuscriptId, item.journal, stage?.name || item.currentStage]
            : [excerpt(item.notes), item.journal]
        return [
          {
            id: item.id,
            type: 'submission' as const,
            title: item.title,
            detail: detail.filter(Boolean).join(' · '),
            reviewId: review ? review.id : undefined
          }
        ]
      })
    ]
  }, [needle, tasks, projects, papers, submissions])
  const filtered = scope === 'all' ? matches : matches.filter((result) => result.type === scope)
  const results = filtered.slice(0, 40)
  const resetSelection = () => {
    setActiveIndex(0)
    list.current?.scrollTo({ top: 0, behavior: 'instant' })
  }
  const go = (result: SearchResult) => {
    const workbench = useWorkbench.getState()
    if (result.type === 'task') {
      workbench.setSection('planner')
      workbench.navigate('all')
      workbench.selectTask(result.id)
    } else if (result.type === 'paper') {
      const paper = useLibrary.getState().papers.find((item) => item.id === result.id)
      if (paper) openPaperLink(paper)
    } else if (result.type === 'submission') {
      workbench.openRecord({ section: 'submissions', id: result.id, reviewId: result.reviewId })
    } else workbench.openRecord({ section: 'outputs', id: result.id })
    setOpen(false)
  }
  const selected = Math.min(activeIndex, results.length - 1)
  const optionId = (index: number) => `search-result-${index}`
  const move = (step: number) => {
    const index = (selected + step + results.length) % results.length
    setActiveIndex(index)
    document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="全局搜索"
      initialFocus={input}
      className="search-dialog"
    >
      <div className="global-search-input">
        <Search size={19} aria-hidden="true" />
        <input
          ref={input}
          aria-label="全局搜索"
          role="combobox"
          aria-controls="search-options"
          aria-expanded={results.length > 0}
          aria-autocomplete="list"
          aria-activedescendant={selected >= 0 ? optionId(selected) : undefined}
          placeholder={
            scope === 'submission'
              ? '标题、期刊、稿号、状态或审稿意见'
              : '搜索标题、作者、期刊、稿号或任务内容'
          }
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            resetSelection()
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !results.length) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              move(event.key === 'ArrowDown' ? 1 : -1)
            } else if (event.key === 'Enter' && results[selected]) {
              event.preventDefault()
              go(results[selected])
            }
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="清除搜索内容"
            onClick={() => {
              setQuery('')
              resetSelection()
              input.current?.focus()
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div className="search-scopes" role="group" aria-label="搜索范围">
        {scopes.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={scope === key}
            onClick={() => {
              setScope(key)
              resetSelection()
              input.current?.focus({ preventScroll: true })
            }}
          >
            {key === 'all' ? '全部' : labels[key]}
            {needle && (
              <small>
                {key === 'all' ? matches.length : matches.filter((hit) => hit.type === key).length}
              </small>
            )}
          </button>
        ))}
      </div>
      <div
        ref={list}
        className="global-search-results"
        role="listbox"
        aria-label="搜索结果"
        id="search-options"
      >
        {results.map((result, index) => (
          <button
            key={`${result.type}:${result.id}`}
            id={optionId(index)}
            role="option"
            aria-label={[result.title, result.detail, labels[result.type]]
              .filter(Boolean)
              .join(' ')}
            aria-selected={index === selected}
            title={result.title}
            tabIndex={-1}
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => go(result)}
          >
            <WorkspaceGlyph section={sections[result.type]} />
            <span>
              <strong>{highlight(result.title, needle)}</strong>
              {result.detail && <small>{highlight(result.detail, needle)}</small>}
            </span>
            <em>{labels[result.type]}</em>
          </button>
        ))}
      </div>
      {query.trim() && !results.length && (
        <p role="status" className="global-search-empty">
          没有匹配的记录
        </p>
      )}
      <div className="search-tips">
        <span>
          {filtered.length > results.length
            ? '显示前 40 条，共 ' + filtered.length + ' 条'
            : needle
              ? '找到 ' + filtered.length + ' 条记录'
              : '输入关键词开始搜索'}
        </span>
        <span>
          <ArrowUp size={14} />
          <ArrowDown size={14} />
          选择
        </span>
        <span>
          <CornerDownLeft size={14} />
          打开
        </span>
      </div>
    </Dialog>
  )
}
