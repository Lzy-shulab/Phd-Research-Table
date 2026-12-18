import { createContext, useContext } from 'react'
import type { WidgetSnapshot } from '../../shared/widget'

// One snapshot subscription covers the window, including nested editors.
export const DesktopState = createContext<WidgetSnapshot | null>(null)
export function useDesktopSnapshot() {
  const state = useContext(DesktopState)
  if (!state) throw new Error('便签尚未初始化')
  return state
}
