import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { useWorkbench } from '../../stores/workbench'
import type { Task } from '../../../shared/types'
import { dateKey } from '../../lib/dates'
import { useClock } from '../../hooks/use-clock'
import { TaskRow, SortableTaskRow } from './TaskRow'

export function TaskList({
  tasks,
  sortable = false,
  showDate = false,
  timeline
}: {
  tasks: Task[]
  sortable?: boolean
  showDate?: boolean
  timeline?: { clock: string; highlighted: string | null }
}) {
  const today = dateKey(useClock('day'))
  if (!sortable)
    return (
      <div className="task-list">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            today={today}
            showDate={showDate}
            highlighted={timeline?.highlighted === task.id}
            current={
              !!(
                timeline &&
                task.startTime &&
                task.endTime &&
                task.startTime <= timeline.clock &&
                timeline.clock < task.endTime
              )
            }
          />
        ))}
      </div>
    )
  return <ReorderableList tasks={tasks} today={today} showDate={showDate} />
}

function ReorderableList({
  tasks,
  today,
  showDate
}: {
  tasks: Task[]
  today: string
  showDate: boolean
}) {
  const reorder = useWorkbench((s) => s.reorderTasks)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  return (
    <DndContext
      accessibility={{
        screenReaderInstructions: {
          draggable: '按空格选中任务，用方向键调整顺序，再按空格放下；按 Escape 取消。'
        },
        announcements: {
          onDragStart: () => '已选中任务。',
          onDragOver: ({ over }) =>
            over
              ? `移动到第${tasks.findIndex((t) => t.id === over.id) + 1}项。`
              : '已移出任务列表。',
          onDragEnd: () => '任务排序已更新。',
          onDragCancel: () => '已取消排序。'
        }
      }}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return
        const oldIndex = tasks.findIndex((t) => t.id === active.id),
          newIndex = tasks.findIndex((t) => t.id === over.id)
        if (oldIndex >= 0 && newIndex >= 0)
          void reorder(arrayMove(tasks, oldIndex, newIndex).map((t) => t.id))
      }}
    >
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="task-list">
          {tasks.map((task) => (
            <SortableTaskRow key={task.id} task={task} today={today} showDate={showDate} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
