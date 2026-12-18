import { HaloGauge } from '../../interface/HaloGauge'
export function ProgressRing({
  value,
  label,
  small = false,
  children
}: {
  value: number | null
  label: string
  small?: boolean
  children?: React.ReactNode
}) {
  const percent = Math.max(0, Math.min(100, value ?? 0))
  return (
    <span
      className={`progress-ring ${small ? 'is-small' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null ? undefined : Math.round(percent)}
    >
      {!small ? (
        <HaloGauge value={value} />
      ) : (
        <svg viewBox="0 0 144 144" aria-hidden="true">
          <circle className="progress-track" cx="72" cy="72" r="62" />
          <circle
            opacity={percent === 0 ? 0 : 1}
            className="progress-value"
            cx="72"
            cy="72"
            r="62"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={100 - percent}
          />
        </svg>
      )}
      <span className="progress-ring-label">
        {children ?? (
          <>
            <strong>{value === null ? '—' : Math.round(value)}</strong>
            {value !== null && <small>%</small>}
          </>
        )}
      </span>
    </span>
  )
}
