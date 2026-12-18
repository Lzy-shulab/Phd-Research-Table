import { useLayoutEffect, useRef, useState, type PointerEvent, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, PencilLine, Undo2 } from 'lucide-react'
import type { Project, Task } from '../shared/types'
import { localDay } from '../shared/arxiv'
import { MatrixTime } from './MatrixTime'
import { useReducedMotion } from '../renderer/hooks/use-reduced-motion'
import './focus-deck.css'

type Props = {
  tasks: Task[]
  projects: Project[]
  day: string
  inspect: (task: Task) => void
  complete: (task: Task) => Promise<void>
}

const pad = (n: number) => String(n).padStart(2, '0')
const importance = { high: '高优先级', medium: '中优先级', low: '低优先级', none: '' }

function Ticket({
  task,
  project,
  day,
  order,
  count,
  active,
  inspect,
  complete
}: {
  task: Task
  project?: Project
  order: number
  count: number
  active: boolean
} & Pick<Props, 'day' | 'inspect' | 'complete'>) {
  const [busy, setBusy] = useState(false)
  const finished = task.status === 'completed'
  const at = task.scheduledDate === day ? task.startTime : null
  const summary = task.description.trim() || task.milestone.trim()
  const due = task.dueDate
  const checked = task.checklist.filter((t) => t.completed).length
  return (
    <article
      className="focus-ticket"
      data-paper={project?.colorKey ?? 'slate'}
      data-done={finished}
      inert={!active}
      aria-label={'第 ' + order + ' 张，共 ' + count + ' 张'}
    >
      <header>
        <span className="ticket-project">{project?.name ?? '未归属项目'}</span>
        <span className="ticket-order">
          {pad(order)} <i>/</i> {pad(count)}
        </span>
      </header>
      <div className="ticket-content">
        <div className="ticket-time">
          {at ? (
            <span className="ticket-range">
              <MatrixTime value={at} />
              {task.endTime && (
                <>
                  <span>—</span>
                  <MatrixTime value={task.endTime} />
                </>
              )}
            </span>
          ) : (
            <>
              <Clock3 size={16} />
              {task.scheduledDate === day ? '时间待定' : '当日截止'}
            </>
          )}
          {task.estimatedMinutes != null && <span>{task.estimatedMinutes} 分钟</span>}
        </div>
        <h3 title={task.title}>{task.title}</h3>
        {summary && <p>{summary}</p>}
        <div className="ticket-details">
          <time dateTime={day}>{day.replaceAll('-', ' · ')}</time>
          {importance[task.priority] && <span>{importance[task.priority]}</span>}
          {task.checklist.length > 0 && (
            <span>
              子任务 {checked}/{task.checklist.length}
            </span>
          )}
          {due && task.scheduledDate === day && <span>{due.slice(5).replace('-', '/')} 截止</span>}
        </div>
      </div>
      <footer>
        <button type="button" onClick={() => inspect(task)}>
          <PencilLine size={16} />
          详情
        </button>
        <button
          type="button"
          className="ticket-complete"
          disabled={busy}
          onClick={async () => {
            if (busy) return
            setBusy(true)
            try {
              await complete(task)
            } finally {
              setBusy(false)
            }
          }}
        >
          {finished ? <Undo2 size={16} /> : <Check size={16} />}
          {busy ? '保存中' : finished ? '恢复任务' : '完成任务'}
        </button>
      </footer>
    </article>
  )
}

export function FocusDeck({ tasks, projects, day, inspect, complete }: Props) {
  const [selected, setSelected] = useState(() => {
    const now = new Date()
    const time = now.toTimeString().slice(0, 5)
    const live =
      day === localDay(now) &&
      tasks.find(
        (t) =>
          t.status !== 'completed' &&
          t.scheduledDate === day &&
          t.startTime &&
          t.endTime &&
          t.startTime <= time &&
          time < t.endTime
      )
    return live ? live.id : tasks[0]?.id
  })
  const stack = useRef<HTMLElement>(null)
  const gesture = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null)
  const reduced = useReducedMotion()
  const index = Math.max(
    0,
    tasks.findIndex((task) => task.id === selected)
  )
  const count = tasks.length
  const visible = count > 0
  useLayoutEffect(() => {
    const node = stack.current
    const scroll = node?.closest<HTMLElement>('.mobile-scroll, .workspace-body')
    if (!node || !scroll) return
    const viewport = scroll.getBoundingClientRect()
    const bounds = node.getBoundingClientRect()
    const overflow = bounds.bottom - viewport.bottom + 10
    const heading = node.parentElement?.querySelector('.agenda-heading, .list-toolbar')
    if (overflow > 0) {
      const room = (heading?.getBoundingClientRect().top ?? bounds.top) - viewport.top - 8
      scroll.scrollTop += Math.max(0, Math.min(overflow, room))
    }
  }, [visible])
  if (!count) return null
  const at = (offset: number) => (index + offset + count) % count
  const move = (offset: number) => setSelected(tasks[at(offset)]!.id)
  const slots = count === 1 ? [0] : count === 2 ? [0, 1] : [-1, 0, 1]
  const finish = (event: PointerEvent<HTMLDivElement>, cancel: boolean) => {
    const start = gesture.current
    if (start?.id !== event.pointerId) return
    gesture.current = null
    const target = event.currentTarget
    target.removeAttribute('data-drag')
    target.style.removeProperty('--sweep')
    target.style.removeProperty('--tilt')
    const delta = event.clientX - start.x
    if (!cancel && start.active && Math.abs(delta) >= 42) move(delta < 0 ? 1 : -1)
  }
  return (
    <section
      ref={stack}
      className="focus-stack"
      aria-label="专注卡"
      aria-roledescription="轮播"
      tabIndex={0}
      onKeyDown={(e) => {
        if (count < 2 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        e.stopPropagation()
        e.currentTarget.focus({ preventScroll: true })
        move(e.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <div
        className="ticket-stage"
        onPointerDown={(event) => {
          if (
            !event.isPrimary ||
            event.button !== 0 ||
            count < 2 ||
            (event.target as Element).closest('button')
          )
            return
          gesture.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            active: false
          }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const start = gesture.current
          if (start?.id !== event.pointerId) return
          const dx = event.clientX - start.x
          if (
            !start.active &&
            (Math.abs(dx) < 9 || Math.abs(dx) <= Math.abs(event.clientY - start.y))
          )
            return
          start.active = true
          if (reduced) return
          const delta = 135 * Math.tanh(dx / 150)
          event.currentTarget.dataset.drag = 'true'
          event.currentTarget.style.setProperty('--sweep', delta + 'px')
          event.currentTarget.style.setProperty('--tilt', delta / 15 + 'deg')
        }}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onLostPointerCapture={(e) => finish(e, true)}
      >
        {slots.map((offset) => {
          const position = at(offset)
          const task = tasks[position]!
          return (
            <div
              key={task.id}
              className="ticket-plane"
              data-current={offset === 0}
              style={{ '--offset': offset } as CSSProperties}
            >
              <Ticket
                task={task}
                day={day}
                order={position + 1}
                count={count}
                active={offset === 0}
                project={projects.find((p) => p.id === task.projectId)}
                inspect={inspect}
                complete={complete}
              />
              {offset !== 0 && (
                <button
                  type="button"
                  className="ticket-edge"
                  tabIndex={-1}
                  aria-label={'翻到任务 ' + task.title}
                  onClick={() => move(offset)}
                />
              )}
            </div>
          )
        })}
      </div>
      {count > 1 && (
        <nav className="ticket-skip" aria-label="切换专注卡">
          <button type="button" aria-label="上一张专注卡" onClick={() => move(-1)}>
            <ArrowLeft size={18} />
          </button>
          <span role="status" aria-live="polite">
            {index + 1} / {count}
          </span>
          <button type="button" aria-label="下一张专注卡" onClick={() => move(1)}>
            <ArrowRight size={18} />
          </button>
        </nav>
      )}
    </section>
  )
}
