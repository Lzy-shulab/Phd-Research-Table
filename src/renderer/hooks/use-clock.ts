import { useMemo, useSyncExternalStore } from 'react'

// All visible calendars share the same minute boundary. Day-only subscribers
// keep a stable snapshot as the minute hand advances.
const listeners = new Set<() => void>()
let timer: number | undefined
function resync() {
  window.clearTimeout(timer)
  if (document.hidden || !listeners.size) return
  timer = window.setTimeout(resync, 60_000 - Date.now() % 60_000)
  for (const notify of listeners) notify()
}
function subscribe(notify: () => void) {
  listeners.add(notify)
  if (listeners.size === 1) {
    window.addEventListener('focus', resync)
    document.addEventListener('visibilitychange', resync)
    resync()
  }
  return () => {
    listeners.delete(notify)
    if (listeners.size) return
    window.clearTimeout(timer)
    window.removeEventListener('focus', resync)
    document.removeEventListener('visibilitychange', resync)
  }
}
const minute = () => Math.floor(Date.now() / 60_000) * 60_000
const day = () => new Date().setHours(0, 0, 0, 0)

export function useClock(precision: 'minute' | 'day' = 'minute') {
  const stamp = useSyncExternalStore(subscribe, precision === 'minute' ? minute : day)
  return useMemo(() => new Date(stamp), [stamp])
}
