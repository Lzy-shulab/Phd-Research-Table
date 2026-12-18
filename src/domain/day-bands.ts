import type { Task } from '../shared/types'

export function minute(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

export function dayBands(tasks: Task[], day: string) {
  const slots = tasks
    .filter((t) => t.scheduledDate === day && t.startTime)
    .sort((a, b) => a.startTime!.localeCompare(b.startTime!))
  const ends: number[] = []
  const events = slots.map((task) => {
    const start = minute(task.startTime!)
    const end = task.endTime ? minute(task.endTime) : start
    let row = ends.findIndex((last) => last <= start)
    if (row < 0) row = ends.length
    ends[row] = Math.max(start + 20, end)
    return { task, row, start, end }
  })
  return { events, tracks: Math.max(ends.length, 1) }
}
