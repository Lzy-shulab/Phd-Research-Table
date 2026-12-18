import type { ReactNode } from 'react'
import { useSlidingMarker } from '../../hooks/use-sliding-marker'
import { navigateSegments } from '../../lib/segment-keys'

// The existing native buttons own focus, labels and selected state. Moving
// the background separately keeps their hit areas and text stationary.
export function SegmentedControl({ value, label, className = 'segmented-control', children }: {
  value: string
  label: string
  className?: string
  children: ReactNode
}) {
  const marker = useSlidingMarker(value)
  return <div className={className + ' moving-segment'} role="group" aria-label={label} onKeyDown={navigateSegments}>
    <span ref={marker} className="segment-marker" aria-hidden="true" />
    {children}
  </div>
}
