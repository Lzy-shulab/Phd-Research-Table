import { useState } from 'react'
import { parseMinutes } from './dates'

export function useDuration(initialMinutes: number) {
  const [hours, setHours] = useState(String(Math.floor(initialMinutes / 60)))
  const [minutes, setMinutes] = useState(String(initialMinutes % 60))
  const select = (value: number) => {
    setHours(String(Math.floor(value / 60)))
    setMinutes(String(value % 60))
  }
  return { hours, minutes, setHours, setMinutes, select, read: () => parseMinutes(hours, minutes) }
}
export function DurationFields({
  duration,
  shortcuts = false
}: {
  duration: ReturnType<typeof useDuration>
  shortcuts?: boolean
}) {
  const { hours, minutes, setHours, setMinutes, select } = duration
  return (
    <fieldset className="duration-fields">
      <legend>时长</legend>
      <div className="form-pair">
        <label>
          <input
            inputMode="numeric"
            aria-label="小时"
            maxLength={2}
            value={hours}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setHours(e.target.value)}
          />
          小时
        </label>
        <label>
          <input
            inputMode="numeric"
            aria-label="分钟"
            maxLength={2}
            value={minutes}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setMinutes(e.target.value)}
          />
          分钟
        </label>
      </div>
      {shortcuts && (
        <div className="duration-options">
          {[60, 90, 120, 150].map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={Number(hours) * 60 + Number(minutes) === value}
              onClick={() => select(value)}
            >
              {value / 60} 小时
            </button>
          ))}
        </div>
      )}
    </fieldset>
  )
}
