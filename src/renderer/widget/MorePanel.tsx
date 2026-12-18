import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowDown, CheckCircle, ListChecks, PaperPlaneTilt, BookOpenText, Cpu, Gauge, SquaresFour } from '@phosphor-icons/react'
import { desktopPanelTitles, desktopShortcuts, type DesktopShortcut, type WidgetPreferencesPatch } from '../../shared/widget'
import { PanelFrame } from './PanelFrame'
import { PanelFooter } from './PanelFooter'
import { unwrap } from './api'
import { animateDesktopReorder, captureDesktopPositions, hideDesktopFrame } from './desktop-motion'
import { useDesktopSnapshot } from './desktop-snapshot'

const icons = { checkin: CheckCircle, tasks: ListChecks, submissions: PaperPlaneTilt, reading: BookOpenText, gpu: Cpu, codex: Gauge }

function DialPreview({ visible }: { visible: DesktopShortcut[] }) {
  return <div className="desktop-dial-preview">
    <div>
      <strong aria-live="polite">{visible.length ? `已显示 ${visible.length} 个便签` : '仅显示工作台入口'}</strong>
      <p>{visible.length > 1 ? '在屏幕右侧悬停展开转盘，滚动或拖动切换便签。' :
        visible.length === 1 ? '在屏幕右侧悬停展开转盘，点击便签打开。' : '点击屏幕右侧的四格图标，打开工作台。'}</p>
      <p>{visible.length < desktopShortcuts.length ? '右键点击四格图标可打开隐藏的便签。' : '点击便签，或按回车打开选中项。'}</p>
    </div>
    <div className="desktop-dial-sketch" aria-hidden="true">
      <svg className="desktop-dial-scale" viewBox="0 0 90 180">
        {Array.from({ length: 43 }, (_, i) => <path key={i} d={i % 6 ? 'M5 90h3' : 'M5 90h7'} transform={`rotate(${(i - 21) * 4} 90 90)`}/>)}
      </svg>
      {visible.map((id, i) => {
        const Icon = icons[id]
        const angle = ((visible.length - 1) / 2 - i) * 24
        return <span key={id} className="desktop-more-symbol" data-shortcut={id}
          style={{ transform: `rotate(${angle}deg) translateX(-66px) rotate(${-angle}deg)` }}>
          <Icon size={16} weight="duotone"/>
        </span>
      })}
      <SquaresFour className="desktop-dial-hub" size={20} weight="duotone"/>
    </div>
  </div>
}

export function MorePanel() {
  const snapshot = useDesktopSnapshot()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const previousPositions = useRef<ReturnType<typeof captureDesktopPositions>>(new Map())
  const { preferences } = snapshot
  const save = async (patch: WidgetPreferencesPatch) => {
    setBusy(true); setError('')
    try { unwrap(await window.workbench.updateWidgetPreferences(patch)) }
    catch { setError('便签设置未能保存，请重试。') }
    finally { setBusy(false) }
  }
  const move = (id: DesktopShortcut, direction: number) => {
    const order = [...preferences.railOrder], index = order.indexOf(id), next = index + direction
    if (next < 0 || next >= order.length) return
    const [item] = order.splice(index, 1); order.splice(next, 0, item!)
    previousPositions.current = captureDesktopPositions(list.current?.querySelectorAll<HTMLLIElement>('li') ?? [])
    void save({ railOrder: order })
  }
  const entries = preferences.railOrder
  const order = entries.join(',')
  useLayoutEffect(() => {
    const positions = previousPositions.current
    previousPositions.current = new Map()
    return animateDesktopReorder(positions)
  }, [order])
  return <PanelFrame title="便签管理" busy={busy} footer={<PanelFooter status={error ? '未保存' : busy ? '保存中' : '设置自动保存'} actions={<button onClick={event => hideDesktopFrame(event.currentTarget.closest('.desktop-route'))} disabled={busy}><CheckCircle size={24}/><span>完成</span></button>}/> }>
    {error && <p className="desktop-error" role="alert">{error}</p>}
    <div className="desktop-more-content">
      <DialPreview visible={entries.filter(id => !preferences.hiddenPanels.includes(id))}/>
      <div className="desktop-more-columns"><span>便签顺序</span><span>在桌面显示</span></div>
      <ul ref={list} className="desktop-more-list" aria-label="便签顺序与显示">{entries.map((id, index) => {
        const Icon = icons[id], title = desktopPanelTitles[id]
        return <li key={id} data-shortcut={id}>
          <span className="desktop-more-symbol"><Icon size={21} weight="duotone"/></span>
          <span className="desktop-more-title">{title}</span>
          <div className="desktop-more-reorder">
            <button aria-label={`上移${title}`} disabled={busy || index === 0} onClick={() => move(id, -1)}><ArrowUp size={18}/></button>
            <button aria-label={`下移${title}`} disabled={busy || index === entries.length - 1} onClick={() => move(id, 1)}><ArrowDown size={18}/></button>
          </div>
          <input type="checkbox" role="switch" aria-label={`在桌面显示${title}`} checked={!preferences.hiddenPanels.includes(id)} disabled={busy}
            onChange={event => { void save({ hiddenPanels: event.target.checked ? preferences.hiddenPanels.filter(item => item !== id) : [...preferences.hiddenPanels, id] }) }}/>
        </li>
      })}</ul>
    </div>
  </PanelFrame>
}
