import { useCallback, useEffect, useRef, useState } from 'react'

// A preview belongs to a stationary, intentional target. Never let a timer
// reopen it after a click, scroll, workspace switch, or keyboard dismissal.
export function usePreviewAnchor(enabled = true) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const entered = useRef<number | undefined>(undefined)
  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current)
    if (entered.current !== undefined) cancelAnimationFrame(entered.current)
    entered.current = undefined
    setAnchor(null)
  }, [])
  const show = (button: HTMLButtonElement, keyboard: boolean) => {
    dismiss()
    if (!enabled) return
    // Chromium may deliver the scroll that brought this target under the
    // pointer just after pointerover. A later scroll still cancels immediately.
    if (!keyboard) entered.current = requestAnimationFrame(() => { entered.current = undefined })
    timer.current = window.setTimeout(
      () => {
        if (
          button.isConnected &&
          !button.closest('[inert]') &&
          button.matches(keyboard ? ':focus-visible' : ':hover')
        )
          setAnchor(button)
      },
      keyboard ? 120 : 280
    )
  }
  useEffect(() => {
    if (!enabled) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    const scroll = () => { if (entered.current === undefined) dismiss() }
    window.addEventListener('keydown', escape)
    window.addEventListener('pointerdown', dismiss, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('blur', dismiss)
    return () => {
      window.clearTimeout(timer.current)
      if (entered.current !== undefined) cancelAnimationFrame(entered.current)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('pointerdown', dismiss, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('blur', dismiss)
    }
  }, [dismiss, enabled])
  return { anchor, show, dismiss }
}
