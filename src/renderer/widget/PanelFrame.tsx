import { useRef, useState, type ReactNode } from 'react'
import { PushPin as Pin, X, CheckCircle, ListChecks, PaperPlaneTilt, BookOpenText, Cpu, Gauge, DotsThree } from '@phosphor-icons/react'
import { useClock } from '../hooks/use-clock'
import { CompactCompanion } from '../../interface/CompactCompanion'
import { useDesktopSnapshot } from './desktop-snapshot'
import { hideDesktopFrame } from './desktop-motion'
import { unwrap } from './api'

const formatDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' })
const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' })

export function PanelFrame({ title, children, footer, busy = false, covered = false }: { title: string; children: ReactNode; footer?: ReactNode; busy?: boolean; covered?: boolean }) {
  const { preferences } = useDesktopSnapshot()
  const [error, setError] = useState('')
  const root = useRef<HTMLElement>(null)
  const date = useClock('day')
  const collapse = () => hideDesktopFrame(root.current?.closest('.desktop-route'))
  const Icon = title === '任务总览' ? ListChecks : title === '论文投稿' ? PaperPlaneTilt : title === '论文阅读' ? BookOpenText : title === 'GPU 监控' ? Cpu : title === 'Codex 额度' ? Gauge : title === '便签管理' ? DotsThree : CheckCircle
  return <main ref={root} className="desktop-panel" data-keep-awake={busy} inert={covered} aria-hidden={covered}>
    <header className="desktop-header"><span className="desktop-feature-icon"><Icon size={24} weight="duotone"/></span><div><strong>{title}</strong><span>{formatDate.format(date)}&ensp;{weekday.format(date)}</span></div>
      {!covered && <CompactCompanion />}
      <button aria-label="置顶面板" title={preferences.alwaysOnTop ? '取消置顶' : '置顶面板'} aria-pressed={preferences.alwaysOnTop} onClick={() => { void window.workbench.updateWidgetPreferences({ alwaysOnTop: !preferences.alwaysOnTop }).then(unwrap).catch(e => setError(String(e))) }}><Pin size={17} /></button>
      <button aria-label="收起面板" title="收起面板" onClick={collapse}><X size={20} /></button>
    </header>
    {error && <p role="alert" className="desktop-error">{error}</p>}
    <div className="desktop-panel-content">{children}</div>
    {footer}
  </main>
}
