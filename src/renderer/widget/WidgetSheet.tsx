import { motionPolicy } from '../lib/motion-preference'
import { CompactCompanion } from '../../interface/CompactCompanion'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, X } from '@phosphor-icons/react'

interface WidgetSheetProps {
  page: string
  title: string
  close: () => void
  back: () => void
  backLabel: string
  nested?: boolean
  locked?: boolean
  children: ReactNode
}

export function WidgetSheet({ page, title, close, back, backLabel, nested, locked, children }: WidgetSheetProps) {
  const ref = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const motion = useRef<Animation | null>(null)
  const leaving = useRef(false)
  const [trigger] = useState(() => document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const [source] = useState(() => trigger?.getBoundingClientRect())
  // The period switch stays in place. Only drill-down pages replace the content.
  const presentation = page === 'month' ? 'week' : page
  const previous = useRef<string | null>(null)
  const origin = useRef<{ screen: string; link: string; top: number } | null>(null)
  const dismiss = (action: () => void) => {
    if (locked || leaving.current) return
    const target = ref.current
    if (!target || motionPolicy.matches) { action(); return }
    leaving.current = true
    target.dataset.dismissing = 'true'
    target.inert = true
    const style = getComputedStyle(target)
    const from = { opacity: style.opacity, transform: style.transform }
    motion.current?.cancel()
    const animation = target.animate([from, { opacity: 0, transform: 'translateY(8px) scale(.992)' }],
      { duration: 135, easing: 'cubic-bezier(.4,0,.83,.62)', fill: 'forwards' })
    motion.current = animation
    animation.onfinish = action
  }
  const goBack = useRef(back)
  goBack.current = () => {
    if (locked || leaving.current) return
    if (nested) back()
    else dismiss(back)
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      if (event.key === 'Escape') { event.preventDefault(); goBack.current(); return }
      if (event.key !== 'Tab') return
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]') ?? [])].filter(item => item.getClientRects().length)
      const first = items[0], last = items.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    const reduced = motionPolicy
    const finish = () => { if (reduced.matches && motion.current?.playState === 'running') motion.current.finish() }
    document.addEventListener('keydown', key)
    reduced.addEventListener('change', finish)
    return () => {
      document.removeEventListener('keydown', key)
      reduced.removeEventListener('change', finish)
      if (trigger?.isConnected && !trigger.closest('[inert]')) trigger.focus({ preventScroll: true })
    }
  }, [trigger])
  useLayoutEffect(() => {
    leaving.current = false
    const target = ref.current!
    const body = content.current!
    const initial = previous.current === null
    previous.current = presentation
    const restore = origin.current?.screen === presentation ? origin.current : null
    const link = restore && [...body.querySelectorAll<HTMLElement>('[data-sheet-link]')].find(item => item.dataset.sheetLink === restore.link)
    body.scrollTop = restore?.top ?? 0
    if (restore) origin.current = null
    const focus = link || target.querySelector<HTMLButtonElement>('header button')
    focus?.focus({ preventScroll: true })
    if (motionPolicy.matches) return
    if (initial) {
      const box = target.getBoundingClientRect()
      if (source?.width && box.width) {
        const x = Math.max(10, Math.min(90, ((source.x + source.width / 2 - box.x) / box.width) * 100))
        const y = Math.max(10, Math.min(90, ((source.y + source.height / 2 - box.y) / box.height) * 100))
        target.style.setProperty('--sheet-origin', `${x}% ${y}%`)
      }
      motion.current = target.animate([{ opacity: .16, transform: 'translateY(10px) scale(.987)' }, { opacity: 1, transform: 'none' }],
        { duration: 230, easing: 'cubic-bezier(.2,.85,.25,1)' })
    } else {
      motion.current = body.animate([{ opacity: .5, transform: `translateX(${restore ? -12 : 12}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 185, easing: 'cubic-bezier(.2,.85,.25,1)' })
    }
    return () => {
      if (motion.current) motion.current.onfinish = null
      motion.current?.cancel()
    }
  }, [source, presentation])
  return <section ref={ref} role="dialog" aria-modal="true" className={`widget-sheet page-${page}`} aria-label={title}>
    <header>
      <button className="widget-icon-button" disabled={locked} aria-label={backLabel} onClick={() => goBack.current()}><ArrowLeft size={24} strokeWidth={1.6} /></button>
      <h2>{title}</h2>
      <CompactCompanion />
      <button className="widget-icon-button" disabled={locked} aria-label="关闭面板" onClick={() => dismiss(close)}><X size={23} strokeWidth={1.6} /></button>
    </header>
    <div ref={content} className="widget-sheet-content" onClickCapture={event => {
      const link = (event.target as Element).closest<HTMLElement>('[data-sheet-link]')?.dataset.sheetLink
      if (link) origin.current = { screen: presentation, link, top: event.currentTarget.scrollTop }
    }}>{children}</div>
  </section>
}
