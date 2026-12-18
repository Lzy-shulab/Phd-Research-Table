import { priorityLabels } from '../../../shared/labels'
import { memo, type CSSProperties } from 'react'
import { Check, Clock3, GripVertical, MoreHorizontal, CalendarDays, Flag } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Task } from '../../../shared/types'
import { useWorkbench } from '../../stores/workbench'
import { cn } from '../../lib/utils'
import { calendarLabel } from '../../lib/dates'
import { isOverdueTask } from '../../../domain/planner'

type RowProps = { task: Task; today: string; showDate: boolean; current?: boolean; highlighted?: boolean }

export const SortableTaskRow = memo(function SortableTaskRow(props: RowProps) {
  const drag = useSortable({ id: props.task.id })
  return <TaskRow {...props} drag={drag} />
})

export const TaskRow = memo(function TaskRow({
  task, today, showDate, drag, current, highlighted
}: RowProps & { drag?: ReturnType<typeof useSortable> }) {
  const projects = useWorkbench((s) => s.projects)
  const select = useWorkbench((s) => s.selectTask)
  const selected = useWorkbench((s) => s.selectedTaskId === task.id)
  const complete = useWorkbench((s) => s.completeTask)
  const project = projects.find((p) => p.id === task.projectId)
  const dateState = task.status === 'completed' ? 'completed' : isOverdueTask(task, today) ? 'overdue' : task.scheduledDate === today || task.dueDate === today ? 'today' : !task.scheduledDate && !task.dueDate ? 'unscheduled' : null
  const dateStateLabel = dateState === 'completed' ? '已完成' : dateState === 'overdue' ? '逾期' : dateState === 'today' ? '今天' : '无日期'
  const style: CSSProperties | undefined = drag && {
    transform: CSS.Transform.toString(drag.transform),
    transition: drag.transition,
    zIndex: drag.isDragging ? 2 : undefined
  }
  return (
    <div
      ref={drag?.setNodeRef}
      style={style}
      data-testid="task-row"
      data-highlighted={highlighted || undefined}
      data-current-time={current || undefined}
      className={cn(
        'task-row',
        `project-${project?.colorKey ?? 'slate'}`,
        selected && 'selected',
        task.status === 'completed' && 'completed',
        drag?.isDragging && 'dragging'
      )}
    >
      {drag && (
        <button
          className="drag-handle"
          aria-label={`调整顺序 ${task.title}`}
          {...drag.attributes}
          {...drag.listeners}
        >
          <GripVertical size={14} />
        </button>
      )}
      <button
        className="task-checkbox"
        value={task.id}
        role="checkbox"
        aria-checked={task.status === 'completed'}
        aria-label={`${task.status === 'completed' ? '恢复' : '完成'} ${task.title}`}
        onClick={() => void complete(task.id)}
      >
        {task.status === 'completed' && <Check size={12} strokeWidth={2.5} />}
      </button>
      <button className="task-content" title={task.title} aria-expanded={selected} onClick={() => select(task.id)}>
        <span className="task-title">{task.title}</span>
        <span className="task-meta">
          {showDate && dateState && <span className={`task-date-state ${dateState}`}>{dateStateLabel}</span>}
          {!project && <span className="danger-text">待归属项目</span>}
          {project && (
            <span>
              <i className={`project-dot project-${project.colorKey}`} />
              {project.name}
            </span>
          )}
          {task.startTime && (
            <span className="time-meta">
              <Clock3 size={12} />
              {task.startTime}
              {task.endTime ? `–${task.endTime}` : ''}
            </span>
          )}
          {current && <span className="progress-now">进行中</span>}
          {showDate && task.scheduledDate && (
            <span>
              <CalendarDays size={12} />
              {calendarLabel(task.scheduledDate)}
            </span>
          )}
          {task.dueDate && <span>截止 {calendarLabel(task.dueDate)}</span>}
          {!project && !task.startTime && !task.scheduledDate && !task.dueDate && (
            <span>未安排日期</span>
          )}
        </span>
      </button>
      {task.priority !== 'none' && (
        <Flag
          size={15}
          fill="currentColor"
          className={`priority-${task.priority}`}
          aria-label={`${priorityLabels[task.priority]}优先级`}
        />
      )}
      <button
        className="row-more"
        aria-label={`编辑 ${task.title}`}
        onClick={() => select(task.id)}
      >
        <MoreHorizontal size={17} />
      </button>
    </div>
  )
})
