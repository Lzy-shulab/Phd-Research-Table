import type { KeyboardEvent } from 'react'

// Preserve native Tab/Enter behavior. Only a deliberate horizontal move
// selects the neighbouring segment, including on the desktop panel.
export function navigateSegments(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(':scope > button:enabled')]
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  if (index < 0) return
  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : (index + buttons.length + (event.key === 'ArrowLeft' ? -1 : 1)) % buttons.length
  buttons[next]?.focus()
  buttons[next]?.click()
}
