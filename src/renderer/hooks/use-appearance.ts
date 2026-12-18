import { useEffect, useLayoutEffect } from 'react'
import { useWorkbench } from '../stores/workbench'
import { useInterface } from '../stores/interface'
import { applyAppearance } from '../lib/appearance'
export function useAppearance() {
  const appearance = useWorkbench((s) => s.appearance)
  const section = useWorkbench((s) => s.section)
  const ready = useWorkbench((s) => s.ready)
  const preferences = useInterface((s) => s.preferences)
  const loadInterface = useInterface((s) => s.load)
  useEffect(() => { if (ready) void loadInterface() }, [ready, loadInterface])
  useEffect(() => { document.documentElement.dataset.workspaceSection = section }, [section])
  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--interface-font-size', `${preferences.fontSize}px`)
    root.style.setProperty('--panel-opacity', `${preferences.panelOpacity}%`)
    root.style.setProperty('--card-opacity', `${Math.round(preferences.panelOpacity * 0.45)}%`)
    root.dataset.textSize = String(preferences.fontSize)
    root.dataset.density = preferences.compactMode ? 'compact' : 'comfortable'
    root.dataset.sidebar = preferences.sidebarCollapsed ? 'collapsed' : 'expanded'
    root.dataset.encouragement = preferences.encouragementHidden ? 'hidden' : 'shown'
    root.dataset.dock = preferences.dockAutoHide ? 'auto-hide' : 'pinned'
  }, [preferences.fontSize, preferences.panelOpacity, preferences.compactMode, preferences.sidebarCollapsed, preferences.encouragementHidden, preferences.dockAutoHide])
  useLayoutEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const update = () => {
      const theme = appearance === 'system' ? (media.matches ? 'dark' : 'light') : appearance
      const root = document.documentElement
      root.dataset.background = theme === 'dark' ? 'midnight' : 'default'
      const palette = applyAppearance(theme === 'dark')
      void window.workbench.setWindowPalette({ background: palette.base, foreground: palette.text })
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [appearance])
}
