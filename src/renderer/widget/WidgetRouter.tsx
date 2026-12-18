import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { flushSync } from 'react-dom'
import type { DesktopPanel, WidgetSnapshot } from '../../shared/widget'
import { applyAppearance } from '../lib/appearance'
import { cancelDesktopExit, reducedDesktopMotion, showDesktopFrame } from './desktop-motion'
import { DesktopState } from './desktop-snapshot'
import { unwrap } from './api'

const loadPanels = {
  more: () => import('./MorePanel').then(m => ({ default: m.MorePanel })),
  tasks: () => import('./TaskPanel').then(m => ({ default: m.TaskPanel })),
  submissions: () => import('./SubmissionPanel').then(m => ({ default: m.SubmissionPanel })),
  reading: () => import('./ReadingPanel').then(m => ({ default: m.ReadingPanel })),
  gpu: () => import('./GpuPanel').then(m => ({ default: m.GpuPanel })),
  codex: () => import('./CodexPanel').then(m => ({ default: m.CodexPanel })),
  checkin: () => import('./WidgetApp').then(m => ({ default: m.WidgetApp }))
}
const initialPanel = new URLSearchParams(location.search).get('panel') as DesktopPanel | null
const initialKind = initialPanel && Object.hasOwn(loadPanels, initialPanel) ? initialPanel : 'checkin'
const firstPage = loadPanels[initialKind]()
const initialState = window.workbench.widgetSnapshot()

type Route = { kind: DesktopPanel; Page: ComponentType }

export function Panel() {
  const [route, setRoute] = useState<Route>()
  const [snapshot, setSnapshot] = useState<WidgetSnapshot>()
  const [error, setError] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const displayed = useRef<DesktopPanel | undefined>(undefined)
  const scale = snapshot?.scale
  const { theme, glassOpacity } = snapshot?.preferences ?? {}

  useLayoutEffect(() => {
    if (!scale || !theme || !glassOpacity) return
    const root = document.documentElement
    root.style.setProperty('--widget-scale', String(scale))
    root.style.setProperty('--glass-opacity', String(glassOpacity))
    root.dataset.widgetTheme = theme
    applyAppearance(theme === 'midnight')
  }, [scale, glassOpacity, theme])

  useEffect(() => {
    const container = frame.current!
    let active = true
    let generation = 0
    let wanted: DesktopPanel | undefined
    let motion: Animation | undefined
    let latest: WidgetSnapshot | undefined
    const clear = () => { delete container.dataset.routing }
    const cancel = () => {
      if (!motion) return
      motion.onfinish = null
      motion.cancel()
      motion = undefined
    }
    const current = () => container.querySelector<HTMLElement>('.desktop-panel')
    const incoming = (node: HTMLElement, from: Keyframe) => {
      const animation = node.animate([from, { opacity: 1, transform: 'none' }],
        { duration: 230, easing: 'cubic-bezier(.22,.8,.24,1)' })
      motion = animation
      animation.onfinish = () => { motion = undefined; clear() }
    }
    const receive = (next: WidgetSnapshot) => {
      if (!active) return
      latest = next
      setSnapshot(next)
      const panel = next.panel ?? initialKind
      if (panel === wanted) return
      cancelDesktopExit(container)
      wanted = panel
      const request = ++generation
      const node = current()
      const style = motion && node && getComputedStyle(node)
      const from = style ? { opacity: style.opacity, transform: style.transform } : undefined
      cancel()
      if (panel === displayed.current) {
        if (node && from && next.visible && !reducedDesktopMotion()) incoming(node, from)
        else clear()
        return
      }
      const pending = panel === initialKind ? firstPage : loadPanels[panel]()
      void pending.then(({ default: Page }) => {
        if (!active || generation !== request) return
        const previous = displayed.current
        const animate = previous && latest?.visible && !reducedDesktopMotion()
        const order = [...next.preferences.railOrder, 'more']
        const direction = previous && order.indexOf(panel) < order.indexOf(previous) ? -1 : 1
        const commit = () => {
          if (!active || generation !== request) return
          cancel()
          displayed.current = panel
          flushSync(() => { setSnapshot(latest); setRoute({ kind: panel, Page }); setError(false) })
          const url = new URL(location.href)
          url.searchParams.set('panel', panel)
          history.replaceState(null, '', url)
          const target = current()
          if (target && animate && latest?.visible && !reducedDesktopMotion()) {
            incoming(target, { opacity: .2, transform: `translateX(${direction * 17}px)` })
          } else clear()
        }
        if (!node || !animate) { commit(); return }
        container.dataset.routing = 'true'
        motion = node.animate([from ?? { opacity: 1, transform: 'none' },
          { opacity: .15, transform: `translateX(${direction * -8}px)` }],
          { duration: 84, easing: 'cubic-bezier(.4,0,.83,.62)', fill: 'forwards' })
        motion.onfinish = commit
      }).catch(() => {
        if (!active || generation !== request) return
        clear()
        wanted = undefined
        setError(true)
      })
    }
    const off = window.workbench.onWidgetChanged(receive)
    const shown = window.workbench.onDesktopPanelShown(() => showDesktopFrame(container))
    void initialState.then(unwrap).then(value => { if (!latest) receive(value) })
      .catch(() => { if (active && !latest) setError(true) })
    return () => { active = false; cancel(); off(); shown() }
  }, [])

  useLayoutEffect(() => {
    if (route || error) void window.workbench.desktopPanelReady()
  }, [route, error])
  const Page = route?.Page
  return <div ref={frame} data-desktop-page={route?.kind ?? initialKind} className="desktop-route">
    {error ? <div className="desktop-panel desktop-loading" role="alert">便签暂时无法打开。<button onClick={() => location.reload()}>重新加载</button></div>
      : Page && snapshot ? <DesktopState.Provider value={snapshot}><Page key={route!.kind} /></DesktopState.Provider>
        : <div className="desktop-panel desktop-loading" role="status" aria-label="加载面板"><span className="desktop-spinner" /></div>}
  </div>
}
