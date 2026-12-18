import { afterEach, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
import { openDatabase } from '../src/main/database/db'
import { SettingsRepository } from '../src/main/database/repositories/settings'
import { ProjectRepository } from '../src/main/database/repositories/projects'
import { TaskRepository } from '../src/main/database/repositories/tasks'
import { DesktopNotices } from '../src/main/widget/desktop-notices'

afterEach(() => vi.useRealTimers())

const noticeSettings = (initial?: unknown) => {
  let state = initial
  return {
    settings: {
      getDesktopNotices: () => state,
      setDesktopNotices: (next: unknown) => { state = next }
    } as SettingsRepository,
    state: () => state
  }
}

it('keeps only the latest state from each notice stream', () => {
  const store = noticeSettings()
  const notices = new DesktopNotices(() => store.settings, () => [], () => false, () => {})
  notices.publish({ id: 'cpolar:100', kind: 'cpolar', title: 'Cpolar 已更新', detail: 'old.example:100', at: 100 })
  notices.publish({ id: 'cpolar:200', kind: 'cpolar', title: 'Cpolar 已更新', detail: 'new.example:200', at: 200 })
  notices.publish({ id: 'gpu:device-a:100', kind: 'gpu', title: 'GPU 0 已空闲', detail: '旧状态', at: 100 })
  notices.publish({ id: 'gpu:device-a:300', kind: 'gpu', title: 'GPU 0 已空闲', detail: '最新状态', at: 300 })
  notices.publish({ id: 'gpu:device-b:250', kind: 'gpu', title: 'GPU 1 已空闲', detail: '另一张 GPU', at: 250 })

  expect(notices.pending().map(item => item.id)).toEqual(['cpolar:200', 'gpu:device-b:250', 'gpu:device-a:300'])
  expect((store.state() as { events: unknown[] }).events).toHaveLength(3)
})

it('collapses legacy Cpolar notices and clears the stream with one acknowledgement', () => {
  const store = noticeSettings({ events: [
    { id: 'cpolar:100', kind: 'cpolar', title: 'Cpolar 已更新', detail: 'old.example:100', at: 100 },
    { id: 'cpolar:200', kind: 'cpolar', title: 'Cpolar 更新失败', detail: '暂时离线', at: 200 },
    { id: 'cpolar:300', kind: 'cpolar', title: 'Cpolar 已更新', detail: 'new.example:300', at: 300 }
  ], receipts: {} })
  const notices = new DesktopNotices(() => store.settings, () => [], () => false, () => {})

  expect(notices.pending().map(item => item.id)).toEqual(['cpolar:300'])
  notices.acknowledge('cpolar:300')
  expect(notices.pending()).toEqual([])
  expect((store.state() as { events: unknown[] }).events).toEqual([])
})

it('sends a task reminder exactly 30 minutes before start and preserves its receipt across restarts', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-03T14:29:00'))
  const db = openDatabase(':memory:', resolve('src/main/database/migrations'))
  const repo = new TaskRepository(db.db)
  const project = new ProjectRepository(db.db).create({ name: '实验', description: '', colorKey: 'blue' })
  const task = repo.create({ title: '运行消融', projectId: project.id, scheduledDate: '2026-11-03', startTime: '15:00' })
  const create = () => new DesktopNotices(() => new SettingsRepository(db.db), () => repo.list(), () => false, () => {})
  let notices = create()
  try {
    notices.refreshTasks()
    vi.advanceTimersByTime(59_999); expect(notices.pending()).toEqual([])
    vi.advanceTimersByTime(1); expect(notices.pending()[0]).toMatchObject({ kind: 'task', detail: task.title })
    notices.stop(); notices = create(); notices.refreshTasks()
    const id = notices.pending()[0]!.id
    notices.acknowledge(id)
    notices.stop(); notices = create(); notices.refreshTasks()
    expect(notices.pending()).toEqual([])
    repo.update(task.id, { startTime: '15:10' }); notices.refreshTasks()
    vi.advanceTimersByTime(10 * 60_000); expect(notices.pending()).toHaveLength(1)
    vi.advanceTimersByTime(31 * 60_000); notices.refreshTasks()
    expect(notices.pending()).toHaveLength(1)
    repo.complete(task.id, true); notices.refreshTasks()
    expect(notices.pending()).toEqual([])
  } finally { notices.stop(); db.close() }
})
