import { memo, type ReactNode } from 'react'
import type { Paper } from '../../../shared/types'

import { editionFor } from '../../lib/publication-editions'
import { IllustratedCover } from './IllustratedCover'

// Local geometric prints for papers without a commissioned cover.
const series = (n: number, render: (i: number) => ReactNode) =>
  Array.from({ length: n }, (_, i) => render(i))

const prints = {
  tides: (
    <g>
      <circle cx="215" cy="65" r="56" fill="#ff8248" />
      {series(19, (i) => (
        <path
          key={i}
          fill="#2752bc"
          stroke="#edf4ff"
          strokeWidth="1.35"
          d={`M-12 ${69 + i * 4}Q50 ${88 + i * 6} 92 ${54 + i * 5.7}T201 ${62 + i * 4.5}T321 ${56 + i * 3}V186H-12Z`}
        />
      ))}
      <path d="M0 155H300" stroke="#122e78" strokeWidth="8" />
    </g>
  ),
  spectrum: (
    <g transform="translate(152 81) rotate(-21)">
      {series(27, (i) => (
        <ellipse
          key={i}
          rx={32 + i * 1.6}
          ry={65 - i * 0.6}
          cx={i * 8 - 104}
          transform={`rotate(${i * 3 - 38} ${i * 8 - 104} 0)`}
          fill={i < 9 ? '#181b28' : i < 19 ? '#ffbc70' : '#fff7dd'}
          stroke="#cf302b"
          strokeWidth="2"
        />
      ))}
    </g>
  ),
  bloom: (
    <g transform="translate(150,80)">
      {series(45, (i) => (
        <ellipse
          key={i}
          rx="84"
          ry="29"
          fill="none"
          stroke={i % 3 ? '#007660' : '#52a476'}
          transform={`rotate(${i * 4}) skewX(${24 * Math.sin(i * 0.28)})`}
          strokeWidth="1.25"
        />
      ))}
      <circle r="26" fill="#054d46" />
      <circle r="19" fill="#cdf259" />
    </g>
  ),
  transit: (
    <g transform="translate(153 81) rotate(-21)">
      <circle r="74" fill="#4146ba" />
      <g stroke="#b4ddff" fill="none" strokeWidth=".95">
        {series(9, (i) => (
          <ellipse key={i} rx={74 * Math.cos(i * 0.172)} ry="74" />
        ))}
        {series(13, (i) => {
          const y = (i - 6) * 11
          const half = Math.sqrt(74 ** 2 - y ** 2)
          return (
            <path
              key={i}
              d={`M${-half} ${y} q${half} ${-22 * (1 - (y / 77) ** 2)} ${2 * half} 0`}
            />
          )
        })}
      </g>
      <path
        d="M-77-15C-196-37-149 36 3 30S185-32 74-20"
        stroke="#fff8dc"
        strokeWidth="2.2"
        fill="none"
      />
      <circle cx="105" cy="9" r="12" fill="#ffb553" />
      <circle cx="-114" cy="-42" r="2.7" fill="#fff8dc" />
      <path d="M116-28h14m-7-7v14M-97 18h10m-5-5v10" stroke="#fff8dc" strokeWidth="1.5" />
    </g>
  ),
  eclipse: (
    <g>
      <circle cx="97" cy="78" r="66" fill="#ff5937" />
      {series(17, (i) => (
        <circle
          key={i}
          cx={180 + i * 2.7}
          cy="78"
          r={75 - i * 4.4}
          fill="none"
          stroke="#25202b"
          strokeWidth={2.4 + i * 0.07}
        />
      ))}
      <path d="M0 78H300" stroke="#352818" strokeWidth="1" />
    </g>
  ),
  current: (
    <g fill="none">
      {series(34, (i) => (
        <path
          key={i}
          stroke={i < 17 ? '#5644c7' : '#241273'}
          strokeWidth="1.8"
          d={`M-12 ${147 - i * 2.7}C54 ${121 + i * 2} 74 ${-43 + i * 5} 142 ${19 + i * 2.9}S225 ${212 - i * 4.4} 312 ${61 - i * 1.2}`}
        />
      ))}
      <circle cx="207" cy="36" r="16" fill="#ff6229" />
    </g>
  ),
  aperture: (
    <g transform="translate(150 80) scale(1 .74)">
      {series(28, (i) => (
        <path
          key={i}
          transform={`rotate(${(i * 360) / 28})`}
          fill={i % 2 ? '#c8f2c1' : '#77d2b6'}
          d="M12-31 10-108 26-107 17-29Z"
        />
      ))}
      <circle r="38" fill="none" stroke="#bfeaec" />
      <circle r="24" fill="#fed084" />
    </g>
  ),
  layers: (
    <g transform="translate(150 80) rotate(-12)">
      {series(9, (i) => (
        <path
          key={i}
          d={`M-100 ${i * 10 - 42}l100 -37 100 37 -100 37Z`}
          fill={i < 3 ? '#11396d' : i < 6 ? '#abcae2' : '#f2503c'}
          stroke="#fff4e4"
          strokeWidth="2"
        />
      ))}
    </g>
  )
}
const editions = Object.keys(prints) as (keyof typeof prints)[]

export const PublicationPoster = memo(function PublicationPoster({
  paper,
  number
}: {
  paper: Paper
  number: number
}) {
  const illustrated = editionFor(paper)
  if (illustrated) return <IllustratedCover paper={paper} edition={illustrated} />
  const edition = editions[number % editions.length]!
  const year = paper.publishedDate.slice(0, 4) || paper.year
  // A CJK glyph occupies about twice as much space as a Latin character.
  const weight = paper.title.replace(/[\u3000-\u9fff]/g, 'xx').length
  const length = weight > 119 ? 'long' : weight > 78 ? 'medium' : weight > 42 ? 'regular' : 'short'
  return (
    <span className="issue" data-print={edition} data-length={length} aria-hidden="true">
      <span className="issue-masthead">
        <span className="issue-venue">{paper.journal}</span>
        {year && <span className="issue-year">{year}</span>}
      </span>
      <span className="issue-title">{paper.title}</span>
      <span className="issue-plate">
        <svg viewBox="0 0 300 160" focusable="false">
          {prints[edition]}
        </svg>
      </span>
      {paper.authors && <span className="issue-attribution">{paper.authors}</span>}
    </span>
  )
})
