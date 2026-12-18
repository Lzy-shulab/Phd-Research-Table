import { useEffect, useState } from 'react'
import {
  Bell,
  CaretDown,
  Cards,
  Check,
  Circle,
  FunnelSimple,
  ListBullets,
  Plus,
  Repeat
} from '@phosphor-icons/react'
import { FocusDeck } from '../interface/FocusDeck'
import { localDay } from '../shared/arxiv'
import type { Task, Project } from '../shared/types'
import { isOverdueTask, sortTasks, todayPlan } from '../domain/planner'
import { dayBands, minute } from '../domain/day-bands'
import { mobile } from './controller'
import type { EnglishProgress } from '../shared/english'
import { EnglishEntry } from '../english/Entrance'
import { DateStrip, type DateMark } from './DateStrip'
import { dayHeading, shortDay } from './dates'
import { Editor, Empty, ErrorMessage, Confirm, formError } from './ui'
import { taskCreateSchema, projectCreateSchema, validateSchedule } from '../domain/validation'

const scopes = [
  ['day', '按日期'],
  ['all', '全部待办'],
  ['done', '已完成']
] as const
type Scope = (typeof scopes)[number][0]

function DayOverview({
  tasks,
  day,
  clock,
  projects
}: {
  tasks: Task[]
  day: string
  clock: string | null
  projects: Map<string, Project>
}) {
  const { events, tracks } = dayBands(tasks, day)
  if (!events.length) return null
  const now = clock ? minute(clock) : null
  const label = events.map(
    ({ task }) => [task.startTime, task.endTime].filter(Boolean).join('–') + ' ' + task.title
  )
  return (
    <div className="agenda-overview" role="img" aria-label={'日程分布，' + label.join('，')}>
      <div className="agenda-overview-band" style={{ height: Math.max(12, 7 * tracks) }}>
        {events.map(({ task, start, end, row }) => {
          const width = Math.max(end - start, 20)
          return (
            <i
              key={task.id}
              data-color={projects.get(task.projectId ?? '')?.colorKey ?? 'slate'}
              data-finished={task.status === 'completed'}
              data-current={
                now !== null && start <= now && now < end && task.status !== 'completed'
              }
              style={{
                left: Math.min(start, 1440 - width) / 14.4 + '%',
                width: width / 14.4 + '%',
                top: (row * 100) / tracks + '%',
                height: 100 / tracks + '%'
              }}
            />
          )
        })}
        {now !== null && <b style={{ left: now / 14.4 + '%' }} />}
      </div>
      <div className="agenda-overview-times" aria-hidden="true">
        {['00', '06', '12', '18', '24'].map((time) => (
          <span key={time}>{time}</span>
        ))}
      </div>
    </div>
  )
}

function scheduleMarks(tasks: Task[]) {
  const counts = new Map<string, { total: number; done: number }>()
  for (const task of tasks) {
    for (const day of new Set([task.scheduledDate, task.dueDate])) {
      if (!day) continue
      const item = counts.get(day) ?? { total: 0, done: 0 }
      item.total++
      if (task.status === 'completed') item.done++
      counts.set(day, item)
    }
  }
  const marks = new Map<string, DateMark>()
  for (const [date, count] of counts)
    marks.set(date, {
      label: `${count.total} 项，完成 ${count.done} 项`,
      tone: count.total === count.done ? 'complete' : undefined
    })
  return marks
}

export function TaskPage({
  tasks,
  projects,
  english
}: {
  tasks: Task[]
  projects: Project[]
  english: EnglishProgress | null
}) {
  const [view, setView] = useState<Scope>('day'),
    [project, setProject] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [cards, setCards] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null),
    [month, setMonth] = useState(false)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [error, setError] = useState(''),
    [busyId, setBusyId] = useState('')
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  const today = localDay(now),
    date = chosen ?? today
  const clock = now.toTimeString().slice(0, 5)
  const filtered = tasks.filter((t) => !project || t.projectId === project)
  const daily = todayPlan(filtered, date)
  const agenda = [
    ...sortTasks(
      [...daily.scheduled, ...daily.completed.filter((task) => task.scheduledDate === date)],
      'scheduled'
    ),
    ...daily.dueOnly,
    ...daily.completed.filter((task) => task.scheduledDate !== date)
  ]
  const visible =
    view === 'day'
      ? agenda
      : sortTasks(
          filtered.filter((t) => (t.status === 'completed') === (view === 'done')),
          'focus'
        )
  const projectMap = new Map(projects.map((item) => [item.id, item]))
  const complete = async (task: Task) => {
    setBusyId(task.id)
    setError('')
    try {
      await mobile.toggleTask(task)
    } catch (failure) {
      setError(formError(failure))
    } finally {
      setBusyId('')
    }
  }
  const renderItem = (task: Task, timeline: boolean) => {
    const done = task.status === 'completed'
    const assigned = projectMap.get(task.projectId ?? '')
    const overdue = isOverdueTask(task, today)
    const dueOnly = timeline && task.scheduledDate !== date
    const timed = timeline && !dueOnly && task.startTime
    const inProgress = Boolean(
      timed &&
      date === today &&
      !done &&
      task.startTime! <= clock &&
      task.endTime &&
      clock < task.endTime
    )
    const dayLabel = task.scheduledDate ? shortDay(task.scheduledDate) : '待安排'
    const timeLabel = [task.startTime, task.endTime].filter(Boolean).join('–')
    return (
      <li
        key={task.id}
        data-completed={done}
        data-live={inProgress}
        data-color={assigned?.colorKey ?? 'slate'}
      >
        {timeline && (
          <div className="time-stamp">
            <strong>{dueOnly ? '截止' : (task.startTime ?? '待定')}</strong>
            {timed && task.endTime && <span>{task.endTime}</span>}
          </div>
        )}
        <div className="event-card">
          <button className="task-body" onClick={() => setEditing(task)}>
            <strong>{task.title}</strong>
            <span className="event-meta">
              <span className="event-project">{assigned?.name ?? '待归属项目'}</span>
              {task.seriesId && <Repeat aria-label="重复日程" size={14} />}
              {task.reminderMinutes !== null && task.startTime && (
                <Bell aria-label="已设提醒" size={14} />
              )}
              {inProgress && <b>进行中</b>}
              {!timeline && (
                <span>
                  {dayLabel} {timeLabel}
                </span>
              )}
              {task.dueDate && !dueOnly && <span>{shortDay(task.dueDate)} 截止</span>}
              {overdue && <span className="text-warning">已逾期</span>}
              {task.priority === 'high' && !done && <span className="text-warning">优先</span>}
            </span>
          </button>
          <button
            className="task-check icon-button"
            aria-label={`${done ? '重新打开' : '完成'}任务：${task.title}`}
            disabled={busyId === task.id}
            onClick={() => void complete(task)}
          >
            {done ? <Check size={18} weight="bold" /> : <Circle size={23} />}
          </button>
        </div>
      </li>
    )
  }
  return (
    <>
      <div className="agenda-controls">
        <div className="segments" aria-label="任务范围">
          {scopes.map(([id, label]) => (
            <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
        <label className="project-filter" data-active={Boolean(project)}>
          <FunnelSimple size={19} weight={project ? 'fill' : 'regular'} />
          <select
            aria-label="筛选项目"
            value={project}
            onChange={(e) => setProject(e.target.value)}
          >
            <option value="">全部项目</option>
            {projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {project && (
        <button className="filter-name" onClick={() => setProject('')}>
          {projectMap.get(project)?.name ?? '所选项目'} · 清除筛选
        </button>
      )}
      {view === 'day' && (
        <DateStrip
          name="日程日历"
          value={date}
          month={month}
          marks={scheduleMarks(filtered)}
          onChange={(key) => setChosen(key === today ? null : key)}
          onToggle={() => setMonth(!month)}
        />
      )}
      {view === 'day' && !project && (!cards || !visible.length) && (
        <EnglishEntry
          data={english}
          day={date}
          mobile
          save={(value, prior) => mobile.edit('english', 'cet6', value, prior)}
        />
      )}
      <div className="section-title agenda-heading">
        <div>
          <h2>{view === 'day' ? dayHeading(date) : view === 'done' ? '已完成' : '全部待办'}</h2>
          <p role="status">
            {view === 'day'
              ? `${visible.length} 项安排 · 已完成 ${daily.completed.length} 项`
              : `共 ${visible.length} 项`}
          </p>
        </div>
        <div className="agenda-actions">
          {view === 'day' && visible.length > 0 && (
            <button
              className="icon-button focus-toggle"
              aria-label={cards ? '切回任务列表' : '查看专注卡'}
              title={cards ? '任务列表' : '专注卡'}
              aria-pressed={cards}
              onClick={() => {
                if (!cards) setMonth(false)
                setCards(!cards)
              }}
            >
              {cards ? <ListBullets size={22} /> : <Cards size={22} />}
            </button>
          )}
          <button className="button primary" onClick={() => setEditing('new')}>
            <Plus size={18} weight="bold" />
            新增任务
          </button>
        </div>
      </div>
      <ErrorMessage error={error} />
      {view === 'day' && !cards && (
        <DayOverview
          tasks={visible}
          day={date}
          projects={projectMap}
          clock={date === today ? clock : null}
        />
      )}
      {!visible.length ? (
        <Empty
          title={
            view === 'day'
              ? '这一天还没有安排'
              : view === 'done'
                ? '还没有已完成任务'
                : '没有待办任务'
          }
        >
          {view === 'day' ? '点“新增任务”安排这一天。' : '手机和电脑上的任务会在这里同步。'}
        </Empty>
      ) : view === 'day' && cards ? (
        <FocusDeck
          key={date}
          tasks={[...visible.filter((t) => t.status !== 'completed'), ...daily.completed]}
          projects={projects}
          day={date}
          inspect={setEditing}
          complete={complete}
        />
      ) : (
        <ul className="task-list" data-timeline={view === 'day'}>
          {visible.map((task) => renderItem(task, view === 'day'))}
        </ul>
      )}
      {view === 'day' && date === today && daily.overdue.length > 0 && (
        <details className="overdue-tasks">
          <summary>
            <span>逾期待处理 · {daily.overdue.length}</span>
            <CaretDown size={16} />
          </summary>
          <ul className="task-list">
            {sortTasks(daily.overdue, 'focus').map((task) => renderItem(task, false))}
          </ul>
        </details>
      )}
      {editing && (
        <TaskEditor
          key={editing === 'new' ? 'new' : editing.id}
          task={editing === 'new' ? null : editing}
          projects={projects}
          selectedProject={project}
          initialDay={view === 'day' ? date : today}
          close={() => setEditing(null)}
          saved={(task) => {
            if (project && project !== task.projectId) setProject('')
            if (task.scheduledDate)
              setChosen(task.scheduledDate === today ? null : task.scheduledDate)
            if (task.status !== 'completed' && !task.scheduledDate) setView('all')
            else if (view === 'done' && task.status !== 'completed') setView('day')
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

function TaskEditor({
  task,
  projects,
  selectedProject,
  initialDay,
  close,
  saved
}: {
  task: Task | null
  projects: Project[]
  selectedProject: string
  initialDay: string
  close: () => void
  saved: (task: Task) => void
}) {
  const activeProjects = projects.filter((item) => !item.archivedAt)
  const [title, setTitle] = useState(task?.title ?? ''),
    [projectId, setProjectId] = useState(
      task
        ? (task.projectId ?? '')
        : (activeProjects.find((item) => item.id === selectedProject)?.id ??
            (activeProjects.length === 1 ? activeProjects[0]!.id : ''))
    )
  const [newProject, setNewProject] = useState(''),
    [description, setDescription] = useState(task?.description ?? '')
  const [date, setDate] = useState(task ? (task.scheduledDate ?? '') : initialDay),
    [dueDate, setDueDate] = useState(task?.dueDate ?? '')
  const [start, setStart] = useState(task?.startTime ?? ''),
    [end, setEnd] = useState(task?.endTime ?? '')
  const [reminder, setReminder] = useState(task?.reminderMinutes?.toString() ?? '')
  const [priority, setPriority] = useState<Task['priority']>(task?.priority ?? 'none'),
    [checklist, setChecklist] = useState(task?.checklist ?? [])
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false)
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      let targetProject = projectId
      const now = new Date().toISOString()
      const input = taskCreateSchema.parse({
        title,
        description,
        projectId: projectId === 'new' ? null : projectId || null,
        scheduledDate: date || null,
        dueDate: dueDate || null,
        startTime: date && start ? start : null,
        endTime: date && end ? end : null,
        reminderMinutes: reminder === '' ? null : Number(reminder),
        priority,
        checklist
      })
      validateSchedule({
        scheduledDate: input.scheduledDate ?? null,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null
      })
      if (projectId === 'new') {
        const fields = projectCreateSchema.parse({
          name: newProject,
          description: '',
          colorKey: 'sage'
        })
        targetProject = crypto.randomUUID()
        await mobile.edit('project', targetProject, {
          ...fields,
          id: targetProject,
          createdAt: now,
          updatedAt: now,
          archivedAt: null
        })
        setProjectId(targetProject)
      }
      if (!targetProject && (!task || task.projectId))
        throw new Error('请选择项目，或创建一个新项目。')
      const item: Task = {
        id: task?.id ?? crypto.randomUUID(),
        title: input.title,
        description,
        status: task?.status === 'completed' ? 'completed' : date ? 'planned' : 'inbox',
        projectId: targetProject || null,
        priority,
        dueDate: dueDate || null,
        scheduledDate: date || null,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        reminderMinutes: input.reminderMinutes ?? null,
        estimatedMinutes: task?.estimatedMinutes ?? null,
        deferredUntil: task?.deferredUntil ?? null,
        seriesId: task?.seriesId ?? null,
        recurrence: task?.recurrence ?? null,
        occurrenceDate: task?.occurrenceDate ?? null,
        checklist,
        milestone: task?.milestone ?? '',
        linkedPaperId: task?.linkedPaperId ?? null,
        linkedSubmissionId: task?.linkedSubmissionId ?? null,
        sourceType: task?.sourceType ?? 'manual',
        sourceId: task?.sourceId ?? null,
        order: task?.order ?? -Date.now(),
        createdAt: task?.createdAt ?? now,
        updatedAt: now,
        completedAt: task?.completedAt ?? null
      }
      await mobile.edit('task', item.id, item, task)
      saved((mobile.getSnapshot().records['task:' + item.id] as Task | undefined) ?? item)
    } catch (failure) {
      setError(formError(failure))
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    if (!task) return
    setBusy(true)
    try {
      await mobile.edit('task', task.id, null, task)
      close()
    } catch (failure) {
      setError(formError(failure))
      setBusy(false)
    }
  }
  return (
    <Editor title={task ? '编辑任务' : '新增任务'} close={close}>
      <form
        className="edit-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {task?.seriesId && <p className="field-note">每周重复 · 本次修改只影响这一天。</p>}
        <label>
          任务名称
          <input
            required
            maxLength={500}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="准备下一次组会汇报"
          />
        </label>
        <label>
          所属项目
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">选择项目</option>
            {activeProjects.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
            {task?.projectId && !activeProjects.some((p) => p.id === task.projectId) && (
              <option value={task.projectId}>
                {projects.find((p) => p.id === task.projectId)?.name ?? '已归档项目'}
              </option>
            )}
            <option value="new">＋ 创建新项目</option>
          </select>
        </label>
        {projectId === 'new' && (
          <label>
            新项目名称
            <input
              required
              maxLength={100}
              value={newProject}
              onChange={(e) => setNewProject(e.target.value)}
            />
          </label>
        )}
        <div className="form-pair">
          <label>
            计划日期
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            截止日期
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
        </div>
        <div className="form-pair">
          <label>
            开始时间
            <input
              type="time"
              disabled={!date}
              value={start}
              onChange={(e) => {
                setStart(e.target.value)
                if (!e.target.value) setEnd('')
              }}
            />
          </label>
          <label>
            结束时间
            <input
              type="time"
              disabled={!date}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        {date && start && (
          <label>
            电脑提前提醒（分钟）
            <input
              type="number"
              min={0}
              max={43200}
              inputMode="numeric"
              value={reminder}
              onChange={(e) => setReminder(e.target.value)}
              placeholder="留空跟随电脑设置，0 为准时"
            />
          </label>
        )}
        <label>
          优先级
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Task['priority'])}
          >
            <option value="none">普通</option>
            <option value="low">低</option>
            <option value="medium">中</option>
            <option value="high">高</option>
          </select>
        </label>
        <label>
          备注
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={50000}
          />
        </label>
        {checklist.length > 0 && (
          <fieldset>
            <legend>子任务</legend>
            {checklist.map((item) => (
              <label className="check-label" key={item.id}>
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={(e) =>
                    setChecklist(
                      checklist.map((other) =>
                        other.id === item.id ? { ...other, completed: e.target.checked } : other
                      )
                    )
                  }
                />
                {item.text}
              </label>
            ))}
          </fieldset>
        )}
        <ErrorMessage error={error} />
        <button className="button primary full" disabled={busy} type="submit">
          {busy ? '正在保存…' : '保存任务'}
        </button>
        {task && !deleting && (
          <button type="button" className="button text-danger" onClick={() => setDeleting(true)}>
            删除任务
          </button>
        )}
        {deleting && (
          <Confirm
            text="删除后会同步到电脑。"
            busy={busy}
            accept={() => void remove()}
            cancel={() => setDeleting(false)}
          />
        )}
      </form>
    </Editor>
  )
}
