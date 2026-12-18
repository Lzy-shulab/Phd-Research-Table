import { useId } from 'react'

// Small, self-contained bookplate for the daily study cover. No network images.
export function BookArt({ exam = false }: { exam?: boolean }) {
  const id = useId().replaceAll(':', '')
  const ink = exam ? '#233961' : '#125456'
  return (
    <svg viewBox="0 0 194 170" aria-hidden="true" className="en-illustration">
      <defs>
        <linearGradient id={id + '-board'} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor={exam ? '#89aceb' : '#57b7af'} />
          <stop stopColor={exam ? '#455d9d' : '#277e7a'} offset=".43" />
          <stop stopColor={ink} offset="1" />
        </linearGradient>
        <linearGradient id={id + '-paper'} x1="0" y1="0" x2=".95" y2="1">
          <stop stopColor="#fffef5" />
          <stop offset=".82" stopColor="#f1e5cf" />
          <stop offset="1" stopColor="#dbc9aa" />
        </linearGradient>
        <linearGradient id={id + '-gold'} x1="0" y1="0" x2="1" y2=".3">
          <stop stopColor="#c7934e" />
          <stop offset=".33" stopColor="#fff1b8" />
          <stop offset=".8" stopColor="#e4af61" />
          <stop offset="1" stopColor="#cf9144" />
        </linearGradient>
        <pattern
          id={id + '-grain'}
          x="0"
          y="0"
          width="3.5"
          height="3.5"
          patternUnits="userSpaceOnUse"
        >
          <path d="M.3 0V4M0 .3H4" stroke="white" strokeOpacity=".14" strokeWidth=".4" />
        </pattern>
      </defs>
      <g fill="none" stroke="white" opacity=".13">
        {Array.from({ length: 7 }, (_, i) => (
          <circle key={i} cx="112" cy="85" r={66 + i * 6} />
        ))}
      </g>
      <g transform="translate(36 37) rotate(-13 53 59)" className="en-art-rear">
        <rect y="3" width="90" height="113" rx="6" fill="#483a1a" opacity=".29" />
        <rect width="90" height="111" rx="6" fill={'url(#' + id + '-paper)'} stroke="#fff7dc" />
        {[19, 29, 39, 49, 59, 69, 79, 89, 99].map((y) => (
          <path d={'M12 ' + y + 'h65'} key={y} stroke="#c2b294" opacity=".62" />
        ))}
        <path d="M16 1V110" stroke="#da6246" opacity=".45" />
      </g>
      <g transform="translate(64 14) rotate(10 50 70)">
        <rect x="-3" y="7" width="99" height="133" rx="8" fill="#092e3e" opacity=".26" />
        <rect x=".5" y="6" width="98" height="130" rx="8" fill={ink} />
        <rect x="3" y="5" width="93" height="128" rx="6" fill={'url(#' + id + '-paper)'} />
        {[129, 131].map((y) => (
          <path key={y} d={'M9 ' + y + 'H93'} stroke="#c9b68f" strokeWidth=".7" />
        ))}
        <path d="M12 121h13v26l-6.5-5-6.5 5Z" fill="#ec8b5d" stroke="#b45437" strokeWidth=".6" />
        <rect
          width="98"
          height="126"
          rx="7"
          fill={'url(#' + id + '-board)'}
          stroke="#d6fff9"
          strokeOpacity=".45"
        />
        <rect width="98" height="126" rx="7" fill={'url(#' + id + '-grain)'} />
        <path d="M9 .5v125m3-125v125" stroke="#072e4e" opacity=".31" />
        <path d="M13 1v123" stroke="white" opacity=".37" />
        <rect
          x="19"
          y="8"
          width="71"
          height="110"
          rx="3"
          fill="none"
          stroke="#f8e3a6"
          strokeWidth=".8"
          opacity=".78"
        />
        <path d="M28 20h53m-53 85h53" stroke="#fff0c3" strokeWidth=".65" opacity=".75" />
        {exam ? (
          <>
            <circle cx="55" cy="59" r="23.5" fill="none" stroke="#ffeab3" strokeWidth="1.5" />
            <path
              d="m44 58 8 8 15-17"
              stroke={'url(#' + id + '-gold)'}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="5"
            />
          </>
        ) : (
          <text
            x="54"
            y="72"
            textAnchor="middle"
            fontFamily="Georgia,serif"
            fontWeight="normal"
            fontSize="41"
            letterSpacing="-3"
            fill="#fff0c3"
          >
            Aa
          </text>
        )}
        <text
          x="55"
          y="96"
          textAnchor="middle"
          fontFamily="Georgia,serif"
          fontSize="8.5"
          letterSpacing="1.4"
          fill="#ffebbc"
        >
          CET 6
        </text>
      </g>
      <g transform="translate(164 38) rotate(18)" className="en-art-pen">
        <path d="M-2 5Q0 -1 7 5V104l-4.5 18L-2 105Z" fill="#183442" opacity=".28" />
        <rect width="10" height="101" rx="4" fill="#173844" stroke="#0f303a" />
        <path
          d="M1 2h8v5H1zm0 39h8v3H1zm0 54h8v6H1zM.5 101l4.5 17 4.5-17Z"
          fill={'url(#' + id + '-gold)'}
        />
        <path d="M3 8v25" stroke="#ffce72" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M3 48v44" stroke="white" strokeWidth="1.7" opacity=".27" />
      </g>
    </svg>
  )
}
