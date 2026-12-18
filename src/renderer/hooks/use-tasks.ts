import type { Task, TaskPatch } from '../../shared/types'
import { useWorkbench } from '../stores/workbench'

function mergeTask(task: Task, draft?: TaskPatch): Task {
  const value = draft ? { ...task, ...draft } : task
  const status = value.status === 'completed' ? 'completed' : value.scheduledDate ? 'planned' : 'inbox'
  if (value.status === status && (value.scheduledDate || (!value.startTime && !value.endTime))) return value
  return value.scheduledDate ? { ...value, status } : { ...value, status, startTime: null, endTime: null }
}

// All planner surfaces see the same immutable draft snapshot. In particular,
// one title edit must not change the object identity of every other row.
let snapshot: { tasks: Task[]; drafts: Record<string, TaskPatch>; rows: Task[] } | undefined
function selectTasks({ tasks, drafts }: ReturnType<typeof useWorkbench.getState>) {
  if (snapshot?.tasks === tasks && snapshot.drafts === drafts) return snapshot.rows
  const rows = tasks.map(task => mergeTask(task, drafts[task.id]))
  snapshot = { tasks, drafts, rows }
  return rows
}

export function useTasks() {
  return useWorkbench(selectTasks)
}

export function useInspectedTask() {
  return useWorkbench(state => state.section === 'planner' && state.selectedTaskId
    ? selectTasks(state).find(task => task.id === state.selectedTaskId)
    : undefined)
}
