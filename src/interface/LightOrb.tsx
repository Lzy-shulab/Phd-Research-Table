import { memo, useEffect, useLayoutEffect, useRef } from 'react'
import { paintPearl } from './orb-material'
import { followPointer } from './orb-gaze'
import './light-orb.css'

export type OrbMood = 'curious' | 'smile' | 'wink' | 'stars' | 'love' | 'squint'

function Eye({ mood, right }: { mood: OrbMood; right?: boolean }) {
  const fill = '#100f1c'
  if (mood === 'love') return <path d="M0 8C-16-2-6-12 0-6C6-12 16-2 0 8Z" fill="#802053" />
  if (mood === 'stars') return <path d="M0-11Q1-1 9 0Q1 1 0 11Q-1 1-9 0Q-1-1 0-11Z" fill={fill} />
  if (mood === 'squint' || (mood === 'wink' && right))
    return (
      <path
        d="M-5-3L4 0L-5 3"
        transform={right ? 'scale(-1 1)' : undefined}
        fill="none"
        stroke={fill}
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    )
  if (mood === 'smile')
    return (
      <path
        d="M-5.5 2Q0-10 5.5 2"
        stroke={fill}
        strokeWidth="4.8"
        strokeLinecap="round"
        fill="none"
      />
    )
  return (
    <g fill={fill}>
      <rect x="-4.8" y="-9.7" width="9.6" height="19.4" rx="4.8" />
      <circle cx="-2" cy="-5" r="1.35" fill="white" opacity=".9" />
    </g>
  )
}

export const LightOrb = memo(function LightOrb({
  mood,
  pulse,
  reduced
}: {
  mood: OrbMood
  pulse: number
  reduced: boolean
}) {
  const root = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (canvas.current) paintPearl(canvas.current)
  }, [])
  useEffect(() => {
    if (root.current && !reduced) return followPointer(root.current)
  }, [reduced])
  return (
    <span ref={root} className="light-orb" data-mood={mood} data-still={reduced} aria-hidden="true">
      <span className="orb-caustic" />
      <span className="orb-sphere">
        <canvas ref={canvas} />
        <span className="orb-lustre" />
        <svg viewBox="0 0 100 100" className="orb-face pal-pixels" focusable="false">
          <g className="orb-eyes">
            <g transform="translate(39 48)">
              <Eye mood={mood} />
            </g>
            <g transform="translate(61 48)">
              <Eye mood={mood} right />
            </g>
          </g>
        </svg>
      </span>
      {pulse > 0 && !reduced && (
        <span key={pulse} className="orb-echo">
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  )
})
