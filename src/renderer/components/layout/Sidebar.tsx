import { motionPolicy } from '../../lib/motion-preference'
import { SegmentedControl } from '../ui/SegmentedControl'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Dock, Bot, Cloud, Database, FolderCog, Languages, Monitor, Moon, Palette, PanelsTopLeft, RefreshCw, Sun, ChartColumn, CircleGauge, Clock3, Wallet, MessageSquare } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { appearanceLabels } from '../../../shared/labels'
import { modules, plannerViews } from '../../app/modules'
import { useWorkbench } from '../../stores/workbench'
import { useTasks } from '../../hooks/use-tasks'
import { useClock } from '../../hooks/use-clock'
import { dateKey } from '../../lib/dates'
import { selectTasks } from '../../../domain/planner'
import { cn } from '../../lib/utils'
import { MiniCalendar } from './MiniCalendar'
import { LibrarySidebar } from '../literature/LibrarySidebar'
import { OutputsSidebar } from '../outputs/OutputsSidebar'
import { SubmissionsSidebar } from '../submissions/SubmissionsSidebar'
import { settleSpring } from '../../lib/motion'
import { useWorkbenchCodex } from '../../stores/workbench-codex'
import { useInterface } from '../../stores/interface'
import { CodexNewChat } from '../codex/CodexNewChat'
import { useSlidingMarker } from '../../hooks/use-sliding-marker'

const settingsLinks = [
  { id: 'appearance-settings', label: '外观与显示', icon: Palette },
  { id: 'dock-settings', label: '底部导航栏', icon: Dock },
  { id: 'desktop-widget-settings', label: '桌面便签', icon: PanelsTopLeft },
  { id: 'cloud-sync-settings', label: '手机同步', icon: Cloud },
  { id: 'assistant-settings', label: '小研 AI 设置', icon: Bot },
  { id: 'translation-settings-entry', label: '全文翻译', icon: Languages },
  { id: 'storage-settings', label: '文件与数据', icon: FolderCog },
  { id: 'update-settings', label: '软件更新', icon: RefreshCw }
] as const

const reportLinks = [
  { id: 'report-goals', label: '周期目标', icon: CircleGauge },
  { id: 'report-trends', label: '研究趋势', icon: ChartColumn },
  { id: 'report-checkins', label: '研究打卡', icon: Clock3 },
  { id: 'report-finance', label: '津贴到账', icon: Wallet }
] as const

function SectionLinks({ reports = false }: { reports?: boolean }) {
  const items = reports ? reportLinks : settingsLinks
  const [current, setCurrent] = useState<string>(items[0].id)
  const marker = useSlidingMarker(current)
  const requested = useRef<string | null>(null)
  useEffect(() => {
    const fromBottom = [...items].reverse()
    // The workspace may mount after the sidebar when a section is loaded lazily.
    const update = (event: Event) => {
      const scroller = event.target
      if (!(scroller instanceof HTMLElement) || !scroller.matches(reports ? '.reports-body' : '.settings-workspace')) return
      // Don't flash intermediate selections during a smooth scroll. At the
      // bottom two short settings can share the same final scroll position.
      if (requested.current && event.type !== 'scrollend') return
      const target = requested.current && scroller.querySelector('#' + requested.current)
      requested.current = null
      const viewport = scroller.getBoundingClientRect()
      const top = viewport.top + Math.min(100, scroller.clientHeight / 4)
      if (target && target.getBoundingClientRect().top < viewport.bottom - 35 && target.getBoundingClientRect().bottom > top) return
      const last = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
      const active = last ? fromBottom[0] : fromBottom.find(item => {
        const target = scroller.querySelector(`#${item.id}`)
        return target && target.getBoundingClientRect().top <= top
      })
      setCurrent(active?.id ?? items[0].id)
    }
    document.addEventListener('scroll', update, true)
    document.addEventListener('scrollend', update, true)
    return () => {
      document.removeEventListener('scroll', update, true)
      document.removeEventListener('scrollend', update, true)
    }
  }, [items, reports])
  return (
    <nav className="section-links" aria-label={reports ? '研究报表分类' : '设置分类'}>
      <span ref={marker} className="section-selection" aria-hidden="true" />
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={cn('sidebar-link', current === id && 'selected')}
          aria-current={current === id ? 'location' : undefined}
          aria-controls={id}
          onClick={() => {
            setCurrent(id)
            const target = document.getElementById(id)
            if (!target) return
            const behavior = motionPolicy.matches ? 'instant' : 'smooth'
            const scroller = target.closest(reports ? '.reports-body' : '.settings-workspace')
            requested.current = id
            if (id === items[0].id && scroller) scroller.scrollTo({ top: 0, behavior })
            else target.scrollIntoView({ block: 'start', behavior })
          }}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}

function AssistantSidebar() {
  const prompts = useWorkbenchCodex(useShallow(state => state.turns.map(turn => turn.prompt)))
  return <nav className="assistant-sidebar" aria-label="小研 AI 对话">
    <CodexNewChat />
    {prompts.length > 0 && <div className="assistant-sidebar-turns">
      <p className="sidebar-section-label">本次对话</p>
      {prompts.map((prompt, index) => <button key={index} className="sidebar-link" title={prompt} onClick={() => {
        const id = useWorkbenchCodex.getState().turns[index]?.id
        useWorkbenchCodex.setState({ mode: 'chat' })
        requestAnimationFrame(() => document.getElementById(`assistant-turn-${id}`)?.scrollIntoView({ block: 'start', behavior: motionPolicy.matches ? 'instant' : 'smooth' }))
      }}><MessageSquare size={15} /><span>{prompt}</span></button>)}
    </div>}
  </nav>
}

export function Sidebar() {
  const section = useWorkbench((s) => s.section)
  const view = useWorkbench((s) => s.view)
  const navigate = useWorkbench((s) => s.navigate)
  const appearance = useWorkbench((s) => s.appearance)
  const setAppearance = useWorkbench((s) => s.setAppearance)
  const databasePath = useWorkbench((s) => s.databasePath)
  const collapsed = useInterface(state => state.preferences.sidebarCollapsed)
  const tasks = useTasks()
  const now = useClock('day')
  const module = modules.find((m) => m.id === section)!
  return (
    <aside id="workspace-sidebar" className="sidebar" aria-label={module.label} inert={collapsed}>
      {section !== 'codex' && <div className="sidebar-top">
        <span className="sidebar-module">{module.label}</span>
      </div>}
      <div className="sidebar-scroll">
        <div className="sidebar-view" key={section}>
        {section === 'planner' ? (
          <>
            <nav className="planner-nav" aria-label="研究计划视图">
              {plannerViews.map((item) => {
                const count =
                  item.id === 'today'
                    ? selectTasks(tasks, 'today', dateKey(now), null).length
                    : item.id === 'all'
                      ? tasks.length
                      : null
                return (
                  <button
                    key={item.id}
                    className={cn('sidebar-link', view === item.id && 'selected')}
                    aria-current={view === item.id ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                  >
                    {view === item.id && (
                      <motion.span className="nav-selection" layoutId="planner-view-selection" transition={settleSpring} aria-hidden="true" />
                    )}
                    <item.icon size={17} strokeWidth={1.7} />
                    <span>{item.label}</span>
                    {count !== null && count > 0 && <span className="nav-count">{count}</span>}
                  </button>
                )
              })}
            </nav>
            <MiniCalendar />
          </>
        ) : section === 'literature' ? (
          <LibrarySidebar />
        ) : section === 'outputs' ? (
          <OutputsSidebar />
        ) : section === 'submissions' ? (
          <SubmissionsSidebar />
        ) : section === 'reports' ? (
          <SectionLinks key="reports" reports />
        ) : section === 'codex' ? (
          <AssistantSidebar />
        ) : (
          <SectionLinks key="settings" />
        )}
        </div>
      </div>
      <div className="sidebar-footer">
        <div className="local-status" title={databasePath}>
          <Database size={14} />
          <span>数据保存在本机</span>
          <span className="status-dot" />
        </div>
        <div className="appearance-row">
          <span>外观</span>
          <SegmentedControl className="appearance-switch" label="外观" value={appearance}>
            {(
              [
                { id: 'light', icon: Sun },
                { id: 'system', icon: Monitor },
                { id: 'dark', icon: Moon }
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                title={appearanceLabels[item.id]}
                aria-label={appearanceLabels[item.id]}
                aria-pressed={appearance === item.id}
                onClick={() => void setAppearance(item.id)}
                className={appearance === item.id ? 'selected' : ''}
              >
                <item.icon size={14} />
              </button>
            ))}
          </SegmentedControl>
        </div>
      </div>
    </aside>
  )
}
