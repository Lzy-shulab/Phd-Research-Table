import { PanelLeft, Search } from 'lucide-react'
import { useWorkbench } from '../../stores/workbench'
import { WorkspaceMenu } from './WorkspaceMenu'
import { DailyEncouragement } from './DailyEncouragement'
import { version } from '../../../../package.json'
import { useInterface } from '../../stores/interface'
import brandIcon from '../../../../resources/icon.svg'
export function Titlebar() {
  const errors = useWorkbench((s) => s.saveErrors)
  const firstError = Object.keys(errors)[0]
  const ready = useWorkbench(state => state.ready)
  const collapsed = useInterface((state) => state.preferences.sidebarCollapsed)
  const updateInterface = useInterface((state) => state.update)
  return (
    <header className="titlebar">
      <div className="app-brand">
        <button className="titlebar-sidebar-toggle" aria-controls="workspace-sidebar" aria-expanded={!collapsed} aria-label={collapsed ? '展开侧栏' : '收起侧栏'} title={collapsed ? '展开侧栏' : '收起侧栏'} onClick={() => void updateInterface({ sidebarCollapsed: !collapsed })}><PanelLeft size={18} /></button>
        <img className="app-brand-icon" src={brandIcon} alt="" aria-hidden="true" />
        <span>
          PhD <span className="brand-light">科研工作台</span>
        </span>
        <span className="version-badge">{version}</span>
      </div>
      <DailyEncouragement />
      <div className="titlebar-context">
        {ready && <WorkspaceMenu/>}
        {firstError ? (
          <button
            className="danger-text"
            onClick={() => {
              useWorkbench.getState().setSection('planner')
              useWorkbench.getState().selectTask(firstError)
            }}
          >
            任务尚未保存 · 查看修改
          </button>
        ) : ready && (
          <button
            type="button"
            className="titlebar-search"
            title="全局搜索 (Ctrl+K)"
            aria-label="打开全局搜索"
            aria-keyshortcuts="Control+k"
            onClick={() => window.dispatchEvent(new CustomEvent('workbench:command-palette-request'))}
          >
            <Search size={15} />
            <span>搜索</span>
            <kbd>Ctrl K</kbd>
          </button>
        )}
      </div>
    </header>
  )
}
