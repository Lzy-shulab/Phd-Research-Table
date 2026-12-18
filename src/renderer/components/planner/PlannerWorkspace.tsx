import { DeskCompanion } from '../art/DeskCompanion'
import { HaloGauge } from '../../../interface/HaloGauge'
import { FocusDeck } from '../../../interface/FocusDeck'
import { DaySpectrum } from './DaySpectrum'
import { SegmentedControl } from '../ui/SegmentedControl'
import { useMemo, useRef, useState } from 'react'
import {
  ArrowDownWideNarrow,
  CalendarDays,
  CircleCheck,
  ChevronRight,
  Clock3,
  LayoutGrid,
  Layers3,
  List,
  Plus,
  Search,
  Sun,
  CalendarClock,
  PauseCircle,
  Check
} from 'lucide-react'
import { useWorkbench } from '../../stores/workbench'
import type { PlannerView } from '../../../shared/types'
import { useTasks } from '../../hooks/use-tasks'
import { useClock } from '../../hooks/use-clock'
import { useDayCompletion } from '../../hooks/use-day-completion'
import { calendarLabel, dateKey, formatDate } from '../../lib/dates'
import { groupTasks, isOverdueTask, selectTasks, sortTasks, todayPlan, type TaskSort } from '../../../domain/planner'
import { plannerViews } from '../../app/modules'
import { Button } from '../ui/button'
import { QuickCapture, type QuickCaptureHandle } from './QuickCapture'
import { PlanNoteBoard } from './PlanNoteBoard'
import { TaskList } from './TaskList'
import { CalendarView } from './CalendarView'
import { DesktopEnglish } from '../../../english/Entrance'
import { ScheduleGrid } from './ScheduleGrid'
import { ProjectDialog } from '../projects/ProjectDialog'
import { useInterface } from '../../stores/interface'
import { ImportantCountdowns } from './ImportantCountdowns'

function DayProgress({ plan, total }: { plan: ReturnType<typeof todayPlan>; total: number }) {
  const done = plan.completed.length
  return (
    <div className="today-scope-summary" aria-label="今日计划概览" aria-live="polite">
      <div className="today-progress-copy">
        {total > 0 && (
          <span className="today-progress-count" aria-label={`今日任务 ${total} 项，已完成 ${done} 项`}>
            已完成 <strong key={done}>{done}</strong><span> / {total}</span>
          </span>
        )}
        {(plan.dueOnly.length > 0 || plan.overdue.length > 0) && (
          <span className="today-progress-extra">
            {plan.dueOnly.length > 0 && <span>{plan.dueOnly.length} 项仅今天截止</span>}
            {plan.overdue.length > 0 && <span className="danger-text">另有 {plan.overdue.length} 项逾期</span>}
          </span>
        )}
      </div>
      {total > 0 && (
        <HaloGauge className="today-progress-ring" small check value={100 * done / total}
          label={Math.round(100 * done / total) + '%'} />
      )}
    </div>
  )
}

// The outgoing pane keeps its own view until the transition finishes.
export function PlannerWorkspace({ view }: { view: PlannerView }) {
  const projects = useWorkbench((s) => s.projects)
  const calendarDate = useWorkbench((s) => s.calendarDate)
  const focusCapture = useWorkbench((s) => s.focusCapture)
  const [sort, setSort] = useState<TaskSort>('focus')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [focusScope, setFocusScope] = useState<'today' | 'tomorrow' | 'due' | 'overdue' | null>(null)
  const [newProject, setNewProject] = useState(false)
  const [managedProjectId, setManagedProjectId] = useState<string | null>(null)
  const [todayLayout, setTodayLayout] = useState<'list' | 'schedule' | 'cards'>('list')
  const [highlighted, setHighlighted] = useState<string | null>(null)
  const plannerDisplay = useInterface((state) => state.preferences.plannerDisplay)
  const setPlannerDisplay = useInterface((state) => state.update)
  const capture = useRef<QuickCaptureHandle>(null)
  const tasks = useTasks(),
    now = useClock(view === 'today' ? 'minute' : 'day'),
    today = dateKey(now)
  const tomorrowDate = new Date(now)
  tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrow = dateKey(tomorrowDate)
  const weekDate = new Date(now)
  weekDate.setDate(weekDate.getDate() + 7)
  const nextWeek = dateKey(weekDate)
  const plan = useMemo(() => todayPlan(view === 'today' ? tasks : [], today), [tasks, today, view])
  const feedback = useDayCompletion(plan.completed)
  const needle = query.toLowerCase()
  const matchesQuery = (task: (typeof tasks)[number]) =>
    !needle || `${task.title} ${task.description}`.toLowerCase().includes(needle)
  const overdue = sortTasks(plan.overdue.filter(matchesQuery), 'scheduled')
  const todayScheduled = sortTasks(plan.scheduled.filter(matchesQuery), 'scheduled')
  const todayDueOnly = sortTasks(plan.dueOnly.filter(matchesQuery), 'manual')
  const todayCompleted = sortTasks(plan.completed.filter(matchesQuery), 'manual')
  const dayTotal = plan.scheduled.length + plan.dueOnly.length + plan.completed.length
  const todayHasWork = dayTotal + plan.overdue.length > 0
  const title = plannerViews.find((v) => v.id === view)?.label ?? '全部任务'
  const noteView = view === 'all' && plannerDisplay === 'notes'
  const selectedTasks = view === 'today'
    ? [...plan.scheduled, ...plan.dueOnly, ...plan.completed]
    : view === 'calendar' ? [] : view === 'all' ? tasks : selectTasks(tasks, view, today, null)
  const filtered = selectedTasks.filter(
    (t) =>
      matchesQuery(t) &&
      (view !== 'all' || !focusScope || (t.status !== 'completed' && (focusScope === 'today' ? (!t.deferredUntil || t.deferredUntil <= today) && (t.scheduledDate === today || t.dueDate === today) : focusScope === 'tomorrow' ? (!t.deferredUntil || t.deferredUntil <= tomorrow) && (t.scheduledDate === tomorrow || t.dueDate === tomorrow) : focusScope === 'overdue' ? isOverdueTask(t, today) : !!t.dueDate && t.dueDate >= today && t.dueDate <= nextWeek))) &&
      (view !== 'all' ||
        statusFilter === 'all' ||
        (statusFilter === 'completed' ? t.status === 'completed' : t.status !== 'completed'))
  )
  const sorted = view === 'today' ? filtered : sortTasks(filtered, sort)
  const { activeCount, completedCount, overdueCount, todayCount, tomorrowCount, dueSoonCount } = useMemo(() => {
    const counts = { activeCount: 0, completedCount: 0, overdueCount: 0, todayCount: 0, tomorrowCount: 0, dueSoonCount: 0 }
    if (view !== 'all') return counts
    for (const task of tasks) {
      if (task.status === 'completed') { counts.completedCount++; continue }
      counts.activeCount++
      if (isOverdueTask(task, today)) counts.overdueCount++
      if ((!task.deferredUntil || task.deferredUntil <= today) && (task.scheduledDate === today || task.dueDate === today)) counts.todayCount++
      if ((!task.deferredUntil || task.deferredUntil <= tomorrow) && (task.scheduledDate === tomorrow || task.dueDate === tomorrow)) counts.tomorrowCount++
      if (task.dueDate && task.dueDate >= today && task.dueDate <= nextWeek) counts.dueSoonCount++
    }
    return counts
  }, [tasks, view, today, tomorrow, nextWeek])
  const anytime = todayScheduled.filter((task) => !task.startTime)
  const scheduled = todayScheduled.filter((task) => !!task.startTime)
  const defaults = {
    scheduledDate: view === 'today' ? today : view === 'calendar' ? calendarDate : null,
    projectId: null
  }
  const sortable = view === 'all' && sort === 'manual' && !query && statusFilter === 'all'
  const EmptyIcon = view === 'completed' ? CircleCheck : view === 'today' ? Sun : CalendarDays
  const emptyTitle = query
    ? '没有匹配的任务。'
    : view === 'today'
      ? '今天还没有安排研究任务。'
      : view === 'completed'
        ? '完成的研究工作会出现在这里。'
        : view === 'upcoming'
          ? '暂时没有未来任务。'
          : '这里还没有任务。'
  return (
    <main className="planner-workspace" data-planner-view={view}>
      <header className="workspace-header">
        <div>
          <div className="heading-line">
            <h1>{title}</h1>
            {view==='today'&&<DesktopEnglish day={today}/>}
          </div>
          {view === 'today' && <p><time dateTime={today}>{formatDate(now)}</time></p>}
        </div>
        <DeskCompanion section="planner" done={plan.completed.length} total={dayTotal} />
        {view === 'today' && todayHasWork && <DayProgress plan={plan} total={dayTotal} />}
        {view === 'today' && <DaySpectrum tasks={selectedTasks} day={today} projects={projects}
          clock={now.toTimeString().slice(0, 5)} point={highlighted} setPoint={setHighlighted} />}
        {view === 'all' && (
          <div className="all-task-counts">
            <span><strong>{activeCount}</strong> 待推进</span>
            <span><strong>{completedCount}</strong> 已完成</span>
          </div>
        )}
      </header>
      <div className="workspace-body" onClickCapture={view === 'today' ? feedback.capture : undefined}>
        {view === 'today' && <span className="day-check-mark" ref={feedback.mark} aria-hidden="true"><Check size={14} strokeWidth={3} /></span>}
        <QuickCapture
          ref={capture}
          defaults={defaults}
          context={
            view === 'today'
              ? '今日计划'
              : view === 'calendar'
                ? calendarLabel(calendarDate)
                : view === 'upcoming'
                  ? '创建后安排日期'
                  : '未安排日期'
          }
        />
        {view === 'all' && <ImportantCountdowns />}
        {view === 'all' && <section className="all-task-overview" aria-label="任务概览">
          <div className="all-task-focus"><strong>接下来关注</strong><div>
            {overdueCount > 0 && <button className="focus-overdue" aria-pressed={focusScope === 'overdue'} onClick={() => setFocusScope(focusScope === 'overdue' ? null : 'overdue')}><span>逾期</span><small>{overdueCount} 项</small></button>}
            <button className="focus-today" aria-pressed={focusScope === 'today'} onClick={() => setFocusScope(focusScope === 'today' ? null : 'today')}><span>今天</span><small>{todayCount} 项</small></button>
            <button className="focus-tomorrow" aria-pressed={focusScope === 'tomorrow'} onClick={() => setFocusScope(focusScope === 'tomorrow' ? null : 'tomorrow')}><span>明天</span><small>{tomorrowCount} 项</small></button>
            <button className="focus-due" aria-pressed={focusScope === 'due'} onClick={() => setFocusScope(focusScope === 'due' ? null : 'due')}><span>七日内截止</span><small>{dueSoonCount} 项</small></button>
          </div>{focusScope && <button className="focus-clear" onClick={() => setFocusScope(null)}>清除聚焦</button>}</div>
        </section>}
        {view === 'today' && overdue.length > 0 && (
          <section className="overdue-panel" aria-labelledby="overdue-heading">
            <div className="overdue-heading"><div><CalendarClock size={17} /><h2 id="overdue-heading">逾期待处理</h2><span>{overdue.length}</span></div></div>
            <div className="overdue-list">
              {overdue.map((task) => <article key={task.id} className="overdue-row">
                <button className="overdue-title" onClick={() => useWorkbench.getState().selectTask(task.id)}><strong>{task.title}</strong><span>{task.scheduledDate && `原计划 ${calendarLabel(task.scheduledDate)}`}{task.scheduledDate && task.dueDate ? ' · ' : ''}{task.dueDate && `截止 ${calendarLabel(task.dueDate)}`}</span></button>
                <div className="overdue-actions">
                  <Button variant="ghost" className="action-positive" onClick={() => void useWorkbench.getState().completeTask(task.id)}><Check size={14} />完成</Button>
                  <Button variant="ghost" className="action-companion" onClick={() => useWorkbench.getState().editTask(task.id, { scheduledDate: task.scheduledDate && task.scheduledDate < today ? today : task.scheduledDate, dueDate: task.dueDate && task.dueDate < today ? today : task.dueDate, deferredUntil: null }, true)}><CalendarDays size={14} />日期改到今天</Button>
                  <Button variant="ghost" className="action-warm" onClick={() => useWorkbench.getState().editTask(task.id, { deferredUntil: tomorrow }, true)}><PauseCircle size={14} />暂缓到明天</Button>
                </div>
              </article>)}
            </div>
          </section>
        )}
        {view === 'calendar' ? (
          <CalendarView tasks={tasks} />
        ) : (
          <>
            {(view !== 'today' || todayHasWork || query) && <div className="list-toolbar">
              {view !== 'today' && <span className="task-summary">
                {view === 'all' ? `当前显示 ${filtered.length} 项任务` : `${filtered.length} 项${view === 'completed' ? '已完成任务' : '任务'}`}
              </span>}
              <div className="list-controls">
                {view === 'today' && (
                  <SegmentedControl className="plan-layout-switch" label="今日计划布局" value={todayLayout}>
                    <button
                      aria-pressed={todayLayout === 'list'}
                      onClick={() => setTodayLayout('list')}
                    >
                      <List size={15} />
                      任务列表
                    </button>
                    <button
                      aria-pressed={todayLayout === 'schedule'}
                      onClick={() => setTodayLayout('schedule')}
                    >
                      <Clock3 size={14} />
                      时间安排
                    </button>
                    <button aria-pressed={todayLayout === 'cards'} onClick={() => setTodayLayout('cards')}>
                      <Layers3 size={15} />专注卡
                    </button>
                  </SegmentedControl>
                )}
                {view === 'all' && <SegmentedControl className="plan-layout-switch" label="任务显示方式" value={plannerDisplay}><button aria-pressed={plannerDisplay === 'list'} onClick={() => void setPlannerDisplay({ plannerDisplay: 'list' })}><List size={14} />任务列表</button><button aria-pressed={plannerDisplay === 'notes'} onClick={() => void setPlannerDisplay({ plannerDisplay: 'notes' })}><LayoutGrid size={14} />项目卡片</button></SegmentedControl>}
                {view === 'all' && (
                  <select
                    className="task-status-filter"
                    aria-label="任务完成状态"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">全部状态</option>
                    <option value="active">未完成</option>
                    <option value="completed">已完成</option>
                  </select>
                )}
                <label className="task-search">
                  <Search size={14} />
                  <input
                    aria-label="筛选任务"
                    placeholder="筛选任务"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                {view === 'all' && (
                  <label className="sort-select" title={noteView ? '项目卡片内的任务排序' : '任务排序'}>
                    <ArrowDownWideNarrow size={14} />
                    <select
                      aria-label={noteView ? '项目卡片内的任务排序' : '任务排序'}
                      value={sort}
                      onChange={(e) => setSort(e.target.value as TaskSort)}
                    >
                      <option value="focus">近期优先</option>
                      <option value="manual">{noteView ? '项目内手动排序' : '手动排序'}</option>
                      <option value="scheduled">计划日期</option>
                      <option value="priority">优先级</option>
                      <option value="title">标题</option>
                      <option value="updated">最近修改</option>
                    </select>
                  </label>
                )}
              </div>
            </div>}
            {view === 'today' ? (
              <>
                {filtered.length === 0 && overdue.length === 0 && (
                  <div className="empty-state today-empty">
                    <div className="empty-icon"><Sun size={25} strokeWidth={1.3} /></div>
                    <h2>{query ? '没有匹配的今日任务。' : '今天还没有安排研究任务。'}</h2>
                    <div className="today-empty-actions">
                      {query ? <Button onClick={() => setQuery('')}>清除搜索</Button> : <>
                        <Button variant="primary" onClick={focusCapture}><Plus size={15} />添加今日任务</Button>
                        <Button onClick={() => useWorkbench.getState().navigate('all', null)}>查看全部任务</Button>
                      </>}
                    </div>
                  </div>
                )}
                {todayLayout === 'list' && todayScheduled.length > 0 && (
                  <section className="task-section today-task-section">
                    <div className="section-heading"><h2>今天要做 <span>{todayScheduled.length}</span></h2></div>
                    <TaskList tasks={todayScheduled} timeline={{clock:now.toTimeString().slice(0, 5), highlighted}} />
                  </section>
                )}
                {todayLayout === 'schedule' && todayScheduled.length > 0 && <>
                  {anytime.length > 0 && <section className="task-section today-task-section"><div className="section-heading"><h2>未指定时间 <span>{anytime.length}</span></h2></div><TaskList tasks={anytime} /></section>}
                  {scheduled.length > 0 && <section className="task-section today-task-section"><div className="section-heading"><h2>时间安排 <span>{scheduled.length}</span></h2></div><ScheduleGrid dates={[now]} tasks={scheduled} compact /></section>}
                </>}
                {todayLayout === 'cards' ? <FocusDeck key={today} tasks={[...todayScheduled, ...todayDueOnly, ...todayCompleted]}
                  projects={projects} day={today} inspect={task => useWorkbench.getState().selectTask(task.id)}
                  complete={task => useWorkbench.getState().completeTask(task.id)} /> : <>
                  {todayDueOnly.length > 0 && <section className="task-section today-task-section"><div className="section-heading"><h2>今天截止，尚未安排到今天 <span>{todayDueOnly.length}</span></h2></div><TaskList tasks={todayDueOnly} showDate /></section>}
                  {todayCompleted.length > 0 && <details className="today-collapsible"><summary><ChevronRight size={16} />已完成 <strong>{todayCompleted.length}</strong></summary><TaskList tasks={todayCompleted} showDate /></details>}
                </>}
              </>
            ) : noteView ? (
              <PlanNoteBoard
                tasks={sorted}
                allTasks={selectedTasks}
                projects={projects}
                filtered={!!query.trim() || statusFilter !== 'all'}
                sortable={sortable}
                showDate
                onAdd={(id) => {
                  focusCapture()
                  capture.current?.focusProject(id)
                }}
                onManage={setManagedProjectId}
                onNewProject={() => setNewProject(true)}
              />
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">
                  <EmptyIcon size={25} strokeWidth={1.3} />
                </div>
                <h2>{emptyTitle}</h2>
                {query && <Button onClick={() => setQuery('')}>清除搜索</Button>}
                {view !== 'completed' && !query && (
                  <Button onClick={focusCapture}>
                    <Plus size={15} />
                    新建任务
                  </Button>
                )}
              </div>
            ) : view === 'upcoming' || view === 'completed' ? (
              groupTasks(sorted, view === 'completed').map(([date, group]) => (
                <section className="task-section" key={date}>
                  <div className="section-heading">
                    <h2>
                      {calendarLabel(date, 'M月d日 EEEE')} <span>{group.length}</span>
                    </h2>
                  </div>
                  <TaskList
                    tasks={
                      view === 'upcoming'
                        ? sortTasks(group, 'scheduled')
                        : [...group].sort((a, b) =>
                            (b.completedAt ?? '').localeCompare(a.completedAt ?? '')
                          )
                    }
                    showDate={view === 'completed'}
                  />
                </section>
              ))
            ) : (
              <TaskList tasks={sorted} sortable={sortable} showDate />
            )}
            
          </>
        )}
      </div>
      {newProject && <ProjectDialog onClose={() => setNewProject(false)} />}
      {managedProjectId && (
        <ProjectDialog
          project={projects.find((project) => project.id === managedProjectId)}
          onClose={() => setManagedProjectId(null)}
        />
      )}
    </main>
  )
}
