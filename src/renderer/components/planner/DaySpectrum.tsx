import type { Task, Project } from '../../../shared/types'
import { MatrixTime } from '../../../interface/MatrixTime'
import { useWorkbench } from '../../stores/workbench'

import { dayBands, minute } from '../../../domain/day-bands'

export function DaySpectrum({
  tasks,
  day,
  projects,
  clock,
  point,
  setPoint
}: {
  tasks: Task[]
  day: string
  projects: Project[]
  clock: string
  point: string | null
  setPoint: (next: string | null) => void
}) {
  const { events, tracks } = dayBands(tasks, day)
  const viewed = events.find((event) => event.task.id === point)
  return (
    <div className="day-spectrum" role="group" aria-label="今天的时间轴">
      <MatrixTime value={clock} />
      <div className="spectrum-track" style={{ height: Math.max(34, 14 + tracks * 9) }}>
        <div className="spectrum-ticks" aria-hidden="true">
          {Array.from({ length: 97 }, (_, i) => (
            <i key={i} data-weight={i % 12 === 0 ? 'label' : i % 4 === 0 ? 'hour' : 'minute'}>
              {i % 12 === 0 && <span>{String(i / 4).padStart(2, '0')}</span>}
            </i>
          ))}
        </div>
        <div className="spectrum-slots">
          {events.map(({ task, row, start, end }) => {
            const project = projects.find((item) => item.id === task.projectId)
            const label =
              [task.startTime, task.endTime].filter(Boolean).join('–') + ' ' + task.title
            return (
              <button
                type="button"
                key={task.id}
                className={'spectrum-event project-' + (project?.colorKey ?? 'slate')}
                style={{
                  left: Math.min(99, start / 14.4) + '%',
                  width: (end - start) / 14.4 + '%',
                  height: 100 / tracks + '%',
                  top: (row * 100) / tracks + '%'
                }}
                aria-label={'查看 ' + label}
                data-finished={task.status === 'completed'}
                data-now={
                  task.status !== 'completed' && start <= minute(clock) && minute(clock) < end
                }
                onFocus={() => setPoint(task.id)}
                onBlur={() => setPoint(null)}
                onPointerEnter={() => setPoint(task.id)}
                onPointerLeave={() => setPoint(null)}
                onClick={() => {
                  setPoint(null)
                  useWorkbench.getState().selectTask(task.id)
                }}
              />
            )
          })}
        </div>
        <span
          className="spectrum-needle"
          aria-hidden="true"
          style={{ left: minute(clock) / 14.4 + '%' }}
        />
        {viewed && (
          <span
            className="spectrum-preview"
            aria-hidden="true"
            style={{ left: viewed.start / 14.4 + '%', translate: -viewed.start / 14.4 + '% 0' }}
          >
            <b>{[viewed.task.startTime, viewed.task.endTime].filter(Boolean).join('–')}</b>
            {viewed.task.title}
          </span>
        )}
      </div>
    </div>
  )
}
