import { motion } from 'motion/react'
import { FolderPlus, MoreHorizontal, Plus } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Project, Task } from '../../../shared/types'
import { TaskList } from './TaskList'
import { Button } from '../ui/button'

function ProjectPin() {
  return (
    <div className="paper-pin" aria-hidden="true">
      <span className="pin-base" />
      <span className="pin-cap" />
    </div>
  )
}

export function PlanNoteBoard({
  tasks,
  allTasks,
  projects,
  filtered,
  sortable,
  showDate,
  onAdd,
  onManage,
  onNewProject
}: {
  tasks: Task[]
  allTasks: Task[]
  projects: Project[]
  filtered: boolean
  sortable: boolean
  showDate: boolean
  onAdd: (projectId: string | null) => void
  onManage: (projectId: string) => void
  onNewProject: () => void
}) {
  const known = new Set(projects.map((project) => project.id))
  const groupFor = (task: Task) =>
    task.projectId && known.has(task.projectId) ? task.projectId : null
  const groups = new Map<string | null, Task[]>()
  const totals = new Map<string | null, { count: number; done: number }>()
  for (const task of tasks) {
    const id = groupFor(task)
    const group = groups.get(id) ?? []
    group.push(task)
    groups.set(id, group)
  }
  for (const task of allTasks) {
    const id = groupFor(task)
    const stats = totals.get(id) ?? { count: 0, done: 0 }
    stats.count++
    if (task.status === 'completed') stats.done++
    totals.set(id, stats)
  }
  const notes = projects.flatMap((project) => {
    const items = groups.get(project.id) ?? []
    if (!items.length) return []
    return [
      {
        id: project.id as string | null,
        title: project.name,
        archived: !!project.archivedAt,
        colorKey: project.colorKey,
        tasks: items
      }
    ]
  })
  const unassigned = groups.get(null) ?? []
  if (unassigned.length)
    notes.push({
      id: null,
      title: '待归属项目',
      archived: false,
      colorKey: 'slate' as const,
      tasks: unassigned
    })
  if (!notes.length)
    return (
      <div className="note-board-empty">
        <FolderPlus size={28} strokeWidth={1.3} />
        <h2>{filtered ? '没有匹配的任务' : '这里还没有任务'}</h2>
        {!filtered && (
          <Button onClick={onNewProject}>
            <Plus size={15} />
            新建项目
          </Button>
        )}
      </div>
    )
  return (
    <div className="plan-note-board" aria-label="项目卡片">
      {notes.map((note) => {
        const { count, done: completed } = totals.get(note.id)!
        const noteKey = note.id ?? 'unassigned'
        return (
          <motion.section
            layout="position"
            key={noteKey}
            className={`plan-note project-${note.colorKey}`}
            data-complete={count === completed}
            transition={{ layout: { type: 'spring', stiffness: 440, damping: 38 } }}
            aria-label={`${note.title}项目卡片`}
          >
            <ProjectPin />
            <header className="plan-note-header">
              <h2 title={note.title}>
                <span>{note.title}</span>
              </h2>
              <span className="plan-note-count" aria-label={`已完成 ${completed}，共 ${count} 项`}>
                已完成 {completed} / {count}
              </span>
              {!note.archived && (
                <button
                  className="plan-note-add"
                  aria-label={`添加任务到 ${note.title}`}
                  title="添加任务"
                  onClick={() => onAdd(note.id)}
                >
                  <Plus size={16} />
                </button>
              )}
              {note.id && (
                <button
                  className="plan-note-manage"
                  aria-label={`管理项目 ${note.title}`}
                  title="项目设置"
                  onClick={() => onManage(note.id!)}
                >
                  <MoreHorizontal size={16} />
                  <span>项目设置</span>
                </button>
              )}
            </header>
            <div
              className="project-meter"
              aria-hidden="true"
              style={{ '--divisions': count <= 14 ? count : 1 } as CSSProperties}
            >
              <span style={{ transform: `scaleX(${completed / count})` }} />
            </div>
            <div
              className="plan-note-task-scroll"
              role="region"
              aria-label={`${note.title}任务列表`}
              tabIndex={note.tasks.length > 3 ? 0 : undefined}
            >
              <TaskList tasks={note.tasks} sortable={sortable} showDate={showDate} />
            </div>
            <footer className="plan-note-footer">
              <span>
                {note.archived && '已归档 · '}
                {completed === count ? '全部完成' : `${count - completed} 项待推进`}
              </span>
              {note.tasks.length > 3 && <small>可滚动 · 共 {note.tasks.length} 项</small>}
            </footer>
          </motion.section>
        )
      })}
    </div>
  )
}
