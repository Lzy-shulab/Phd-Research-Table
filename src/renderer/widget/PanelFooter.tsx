import type { MouseEvent, ReactNode } from 'react'
import { ArrowClockwise } from '@phosphor-icons/react'
import { reducedDesktopMotion } from './desktop-motion'

export function PanelFooter({ status, updatedAt, onRefresh, busy = false, refreshLabel = '刷新', actions }: {
  status?: ReactNode; updatedAt?: number | string | null; onRefresh?: () => void; busy?: boolean; refreshLabel?: string; actions?: ReactNode
}) {
  function refresh(event: MouseEvent<HTMLButtonElement>) {
    const icon = event.currentTarget.querySelector('svg')
    if (icon && !reducedDesktopMotion() && !icon.getAnimations().length) {
      icon.animate([{ rotate: '0deg' }, { rotate: '360deg' }],
        { duration: 450, easing: 'cubic-bezier(.22,.75,.28,1)' })
    }
    onRefresh?.()
  }
  return <footer className="desktop-panel-footer">
    <span className="desktop-panel-status" role="status">{status ?? (updatedAt ? <time dateTime={new Date(updatedAt).toISOString()}>{new Date(updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} 更新</time> : '尚未更新')}</span>
    <div>{actions}{onRefresh && <button className="widget-tone-info" aria-label={refreshLabel} disabled={busy} onClick={refresh}><ArrowClockwise size={24}/><span>刷新</span></button>}</div>
  </footer>
}
