import { useId } from 'react'
import './halo-gauge.css'

const marks = (count: number, major: boolean) =>
  Array.from({ length: count }, (_, n) => {
    if ((n % (count / 12) === 0) !== major) return ''
    const angle = (2 * Math.PI * n) / count
    const point = (r: number) =>
      (60 + r * Math.sin(angle)).toFixed(2) + ' ' + (60 - r * Math.cos(angle)).toFixed(2)
    return 'M' + point(44) + 'L' + point(major ? 36 : 40)
  }).join('')
const minor = marks(60, false),
  major = marks(60, true),
  compact = marks(36, false)

// The reading may exceed the goal. Only the angular position saturates.
export function HaloGauge({
  value,
  label,
  className = '',
  small = false,
  check = false
}: {
  value: number | null
  label?: string
  className?: string
  small?: boolean
  check?: boolean
}) {
  const id = useId()
  const percent = Math.max(0, Math.min(100, value ?? 0))
  return (
    <svg
      viewBox="0 0 120 120"
      className={`halo-gauge ${className}`}
      data-full={percent === 100}
      data-small={small}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} x1=".1" y1=".12" x2=".98" y2=".75">
          <stop offset="0%" stopColor="var(--halo-start)" />
          <stop offset="38%" stopColor="currentColor" />
          <stop offset="73%" stopColor="var(--halo-violet)" />
          <stop offset="100%" stopColor="var(--halo-end)" />
        </linearGradient>
      </defs>
      <circle className="halo-bed" cx="60" cy="60" r="52" />
      <path className="halo-minutes" d={small ? compact : minor} />
      <path className="halo-hours" d={major} />
      <g transform="rotate(-90 60 60)" opacity={percent > 0 ? 1 : 0}>
        <circle
          className="halo-arc"
          cx="60"
          cy="60"
          r="52"
          pathLength={100}
          stroke={`url(#${id})`}
          strokeDasharray="100 100"
          strokeDashoffset={100 - percent}
        />
        <g className="halo-tip" style={{ transform: `rotate(${percent * 3.6}deg)` }}>
          <circle cx="112" cy="60" r={small ? 6 : 4.8} />
        </g>
      </g>
      {check && percent === 100 ? (
        <path className="halo-check" d="M44 60l11 11 22-24" />
      ) : (
        label && (
          <text x="60" y="60" textAnchor="middle" dominantBaseline="central">
            {label}
          </text>
        )
      )}
    </svg>
  )
}
