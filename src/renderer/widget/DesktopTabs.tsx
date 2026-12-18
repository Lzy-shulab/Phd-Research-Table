import { motionPolicy } from '../lib/motion-preference'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { navigateSegments } from '../lib/segment-keys'
import { useSlidingMarker } from '../hooks/use-sliding-marker'

export function DesktopTabs({ label, selected, className = '', children }: {
  label: string; selected: string; className?: string; children: ReactNode
}) {
  const marker = useSlidingMarker(selected)
  const previous = useRef(selected)
  useLayoutEffect(() => {
    if (previous.current === selected) return
    previous.current = selected
    if (motionPolicy.matches) return
    const panel = marker.current?.closest('.desktop-panel-content')
    const content = panel?.querySelector('.desktop-list,.submission-list,.gpu-content')
    const motion = content?.animate([{ transform: 'translateY(4px)', opacity: .65 }, { transform: 'none', opacity: 1 }],
      { duration: 175, easing: 'cubic-bezier(.2,.82,.25,1)' })
    return () => motion?.cancel()
  }, [marker, selected])
  return <div onKeyDown={navigateSegments} className={`desktop-tabs desktop-sliding-tabs ${className}`} role="tablist" aria-label={label}>
    <span className="desktop-tab-indicator" aria-hidden="true" ref={marker}/>{children}
  </div>
}
