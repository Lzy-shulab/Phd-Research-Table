import type { Section } from '../../../shared/types'
import { cn } from '../../lib/utils'

// Corresponding miniature objects for the desk, drawn on one 24-unit grid.
// Highlights and recessed parts share the ink of the surrounding control.
const symbols = {
  planner: (
    <>
      <rect
        x="3.2"
        y="4.7"
        width="17.6"
        height="16.2"
        rx="4"
        fill="currentColor"
        fillOpacity=".14"
      />
      <path d="M7.7 2.7v4M16.3 2.7v4M3.7 9.5h16.6" />
      <path d="m8.4 15 2.5 2.3 4.9-5" strokeWidth="2.35" />
    </>
  ),
  literature: (
    <>
      <path d="M12 6.4Q8 3.8 2.2 5.1v13.5Q7 17.3 12 20.3Z" fill="currentColor" fillOpacity=".18" />
      <path d="M12 6.4q4-2.6 9.8-1.3v13.5Q17 17.3 12 20.3M5.5 9l3.3.4m-3.3 3 3.3.4M18.4 9l-3.2.4" />
    </>
  ),
  outputs: (
    <>
      <path d="m5.4 7.5-3.9 1.6 4 10.6m13.1-12.2 3.9 1.6-4 10.6" />
      <rect x="7.5" y="4" width="9" height="15.2" rx="2.1" fill="currentColor" fillOpacity=".29" />
      <path d="M10.2 8.2h3.6m-3.6 3h2.5" strokeWidth="1.5" />
    </>
  ),
  submissions: (
    <>
      <path d="m2.4 10 19.3-7.2-7 18.8-4.1-7.5Z" fill="currentColor" fillOpacity=".14" />
      <path d="M10.6 14.1 21.7 2.8 2.4 10Z" fill="currentColor" fillOpacity=".3" />
      <path d="m7.3 16.7-3.1 3.2" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20v-5m5.4 5v-8m5.2 8v-5m5.3 5V9" strokeWidth="2.7" />
      <path d="m3.3 10.5 5.8-4.4 5.4 2.6 6-5.4" />
    </>
  ),
  codex: (
    <>
      <path
        d="M11.3 4.7c.9 5 2.7 6.9 7.4 7.9-4.7 1-6.5 3-7.4 7.8-1-4.8-2.8-6.8-7.7-7.8 4.9-1 6.7-2.9 7.7-7.9Z"
        fill="currentColor"
        fillOpacity=".25"
      />
      <path d="M18.5 2.1v5.4m-2.7-2.7h5.4M4.5 17.8v3.4M2.8 19.5h3.4" />
    </>
  ),
  settings: (
    <>
      <path d="M3.2 7.2H12m6.1 0h2.7M3.2 16.8H6m6 0h8.8" strokeWidth="2" />
      <circle cx="15" cy="7.2" r="3" fill="currentColor" fillOpacity=".23" />
      <circle cx="9" cy="16.8" r="3" fill="currentColor" fillOpacity=".23" />
    </>
  )
}

export function WorkspaceGlyph({ section, className }: { section: Section; className?: string }) {
  return (
    <span className={cn('workspace-glyph', `glyph-${section}`, className)} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        {symbols[section]}
      </svg>
    </span>
  )
}
