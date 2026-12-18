import type { Section } from '../../../shared/types'

type CharmSection = Exclude<Section, 'planner'>
const sparkle = 'M0-10Q1.8-1.8 10 0Q1.8 1.8 0 10Q-1.8 1.8-10 0Q-1.8-1.8 0-10Z'

function Charm({ section }: { section: CharmSection }) {
  switch (section) {
    case 'literature':
      return (
        <g className="pal-token pal-book">
          <path
            d="M-18-10Q-9-13 0-7Q9-13 18-10V12Q9 10 0 15Q-10 10-18 12Z"
            fill="#5a43c6"
            stroke="#4935a5"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <path
            d="M-16-13Q-7-15 0-9Q8-15 16-13V9Q7 8 0 12Q-8 8-16 9Z"
            fill="#f9f6ff"
            stroke="#a599ff"
            strokeWidth="1.2"
          />
          <path
            d="M0-9V12M-13-6L-4-4M-13-1L-5 1M4-4L12-6M4 1L12-1"
            stroke="#a395da"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path d="M9-13h4v12l-2-2-2 2Z" fill="#f27e41" />
          <path
            className="pal-leaf"
            d="M0-9Q8-15 16-13V9Q7 8 0 12Z"
            fill="#eeeaff"
            stroke="#aea0ea"
          />
        </g>
      )
    case 'submissions':
      return (
        <>
          <path
            className="pal-route"
            d="M9 -14Q67 -55 104 -47C140 -40 125 -8 69 -5Q46 -3 19 0"
            fill="none"
            stroke="var(--pal-color)"
            strokeWidth="2.35"
            strokeLinecap="round"
            strokeDasharray="1 8"
          />
          <g className="pal-token pal-plane">
            <path
              d="M-20-1L19-15 7 16-2 6-9 13-8 4Z"
              fill="#ff692e"
              stroke="#c94214"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M-20-1L19-15-8 4Z" fill="#ffe1b8" />
            <path d="M-8 4L19-15-2 6-9 13Z" fill="#ce4818" />
            <path d="M-2 6L19-15 7 16Z" fill="#ff984b" />
            <path d="M-2 6L19-15" stroke="#ffecb8" strokeWidth="1.5" />
          </g>
        </>
      )
    case 'outputs':
      return (
        <g className="pal-token pal-portfolio">
          {['#3677d9', '#f2533d', '#ffcc45'].map((color, i) => (
            <g key={color} className="pal-print">
              <rect
                x="-11"
                y="-14"
                width="22"
                height="29"
                rx="3"
                fill={color}
                stroke="#fff4dc"
                strokeWidth="1.5"
              />
              <circle cy="-3" r="6.3" fill={i === 2 ? '#f56732' : '#fff6d8'} />
              <path d="M-6 8H6" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )
    case 'reports':
      return (
        <g className="pal-token pal-meter">
          {['#198eb1', '#14c0a4', '#51d9ac'].map((fill, i) => (
            <rect
              key={fill}
              x={-14 + i * 10}
              y={1 - i * 6}
              width="8.4"
              height={12 + i * 6}
              rx="3"
              fill={fill}
              stroke="#dffff6"
              strokeWidth="1.2"
            />
          ))}
        </g>
      )
    case 'settings':
      return (
        <g className="pal-token pal-gear">
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x="-3.4"
              y="-16"
              width="6.8"
              height="8"
              rx="1.7"
              transform={`rotate(${i * 45})`}
              fill="#7295cf"
            />
          ))}
          <circle r="12.5" fill="#91b7f4" stroke="#5b80bd" strokeWidth="1.4" />
          <circle r="6" fill="#284374" stroke="#e1f3ff" strokeWidth="2.6" />
          <circle cy="-9.6" r="1.8" fill="#eefaff" />
        </g>
      )
    case 'codex':
      return (
        <g className="pal-token pal-idea">
          <path
            d={sparkle}
            transform="scale(1.65)"
            fill="#b497ff"
            stroke="#f7f3ff"
            strokeWidth="1.3"
          />
          <path d={sparkle} transform="translate(9 -12) scale(.64)" fill="#4cd7ff" />
        </g>
      )
  }
}

export function CompanionArt({ section, play }: { section: CharmSection; play: number }) {
  return (
    <svg className="pal-art" viewBox="0 0 120 90" aria-hidden="true" focusable="false">
      <g transform="translate(96 70) scale(.9)">
        <g key={play} className={play ? 'pal-performing' : undefined}>
          <Charm section={section} />
        </g>
      </g>
    </svg>
  )
}
