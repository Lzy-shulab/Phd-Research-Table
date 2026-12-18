import { createContext, useContext, useRef } from 'react'

export const CompanionChat = createContext<(() => void) | null>(null)
export const chatHint = '连点三下，和小研对话'

// WebView click.detail is not consistent for taps. Count completed clicks on
// this particular orb, leaving single-click reactions immediate.
export function useCompanionChat(fallback?: () => void) {
  const open = useContext(CompanionChat) ?? fallback
  const taps = useRef({ count: 0, last: 0 })
  function tap() {
    if (!open) return false
    const now = performance.now()
    const count = now - taps.current.last <= 550 ? taps.current.count + 1 : 1
    taps.current = { count: count === 3 ? 0 : count, last: now }
    if (count !== 3) return false
    open()
    return true
  }
  function cancel() {
    taps.current.count = 0
  }
  return { tap, cancel, enabled: !!open }
}
