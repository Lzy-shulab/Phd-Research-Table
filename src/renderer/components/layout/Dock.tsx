import { motionPolicy } from '../../lib/motion-preference'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Section } from '../../../shared/types'
import { modules } from '../../app/modules'
import { useWorkbench } from '../../stores/workbench'
import { useInterface } from '../../stores/interface'
import { cn } from '../../lib/utils'
import { useSlidingMarker } from '../../hooks/use-sliding-marker'
import { WorkspaceGlyph } from '../ui/WorkspaceGlyph'

export function Dock({ prepare }: { prepare: (id: Section) => void }) {
  const section = useWorkbench((s) => s.section)
  const setSection = useWorkbench((s) => s.setSection)
  const autoHide = useInterface((s) => s.preferences.dockAutoHide)
  const hidden = useInterface(s => s.preferences.hiddenDockSections)
  const items = modules.filter(item => !hidden.includes(item.id))
  const order = items.map(item => item.id).join(',')
  const [revealed, setRevealed] = useState(true)
  const container = useRef<HTMLDivElement>(null)
  const indicator = useSlidingMarker(section, order)
  const oldPlaces = useRef(new Map<string, number>())
  const priorWidth = useRef(0)
  // Let the grid lay out the new set first. Only the visual offset animates.
  useLayoutEffect(() => {
    const dock = container.current!
    const buttons = [...dock.querySelectorAll<HTMLElement>('.dock-item')]
    const places = new Map(buttons.map(button => {
      const rect = button.getBoundingClientRect()
      return [button.dataset.section!, rect.x + rect.width / 2]
    }))
    const before = oldPlaces.current
    oldPlaces.current = places
    const width = dock.offsetWidth
    const resized = width !== priorWidth.current
    priorWidth.current = width
    if (resized || !before.size || motionPolicy.matches) return
    const animations: Animation[] = []
    const highlight = dock.querySelector<HTMLElement>('.dock-selection')
    for (const button of buttons) {
      const key = button.dataset.section!
      const from = before.get(key)
      const dx = from == null ? 0 : from - places.get(key)!
      if (from != null && Math.abs(dx) < 1) continue
      if (highlight && dx && button.hasAttribute('aria-current')) {
        animations.push(highlight.animate([{ translate: dx + 'px' },{ translate: '0px' }],
          {duration:270, easing:'cubic-bezier(.2,.85,.25,1)'}))
      }
      animations.push(button.animate(
        from == null ? [{opacity:0, transform:'scale(.86)'}, {opacity:1,transform:'none'}] :
          [{transform:'translateX(' + dx + 'px)'}, {transform:'none'}],
        {duration: 270, easing:'cubic-bezier(.2,.85,.25,1)'}
      ))
    }
    return () => animations.forEach(animation => animation.cancel())
  }, [order])
  const intentTimer = useRef<number | undefined>(undefined)
  const cancelPreparation = () => window.clearTimeout(intentTimer.current)
  useEffect(() => cancelPreparation, [])
  const hideTimer = useRef<number | null>(null)
  const cancelHide = () => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = null
  }
  const reveal = () => { cancelHide(); setRevealed(true) }
  const hide = () => {
    cancelHide()
    if (autoHide) hideTimer.current = window.setTimeout(() => {
      if (!container.current?.querySelector(':focus-visible') && !container.current?.matches(':hover')) setRevealed(false)
    }, 260)
  }
  useEffect(() => {
    cancelHide()
    setRevealed(!autoHide)
    return cancelHide
  }, [autoHide])
  return (
    <div
      ref={container}
      hidden={!items.length}
      style={{ '--dock-count': items.length || 1 } as CSSProperties}
      className={cn('dock-wrap', autoHide && 'dock-auto-hide')}
      data-revealed={!autoHide || revealed ? 'true' : 'false'}
      onPointerEnter={reveal}
      onPointerLeave={hide}
      onFocusCapture={reveal}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hide() }}
    >
      <nav className="dock" aria-label="科研工作空间">
        <span ref={indicator} className="dock-selection" aria-hidden="true">
          <i key={section} className="glide-spark" />
        </span>
        {items.map((item) => (
          <button
            key={item.id}
            data-section={item.id}
            className={cn('dock-item', section === item.id && 'selected')}
            aria-current={section === item.id ? 'page' : undefined}
            onPointerEnter={() => {
              cancelPreparation()
              if (item.id !== section) intentTimer.current = window.setTimeout(() => prepare(item.id), 90)
            }}
            onPointerLeave={cancelPreparation}
            onPointerDown={() => { cancelPreparation(); prepare(item.id) }}
            onFocus={() => prepare(item.id)}
            onClick={() => setSection(item.id)}
          >
            <WorkspaceGlyph section={item.id} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      {autoHide && <span className="dock-reveal-handle" aria-hidden="true" />}
    </div>
  )
}
