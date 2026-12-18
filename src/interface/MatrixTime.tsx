import { memo } from 'react'

// Each column is a five-by-seven numeral. Unchanged digits keep their DOM and
// only pixels whose state changed fade when the clock advances.
const digits: Record<string, number[]> = {
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  ':': [0, 0, 1, 0, 1, 0, 0]
}
const Digit = memo(function Digit({ value, x }: { value: string; x: number }) {
  const width = value === ':' ? 1 : 5
  return (
    <g transform={'translate(' + x + ' 0)'}>
      {digits[value]?.map((bits, y) =>
        Array.from({ length: width }, (_, col) => (
          <circle
            key={y * width + col}
            cx={col + 0.5}
            cy={y + 0.5}
            r=".405"
            opacity={bits & (1 << (width - col - 1)) ? 1 : 0.085}
          />
        ))
      )}
    </g>
  )
})
export function MatrixTime({ value }: { value: string }) {
  const divider = value.indexOf(':')
  const width = 27.2 + (value.length - 5) * 6.4
  return (
    <span className="matrix-time">
      <span className="matrix-label sr-only">{value}</span>
      <svg viewBox={'0 0 ' + width + ' 7'} fill="currentColor" aria-hidden="true">
        {[...value].map((digit, i) => (
          <Digit
            key={i}
            value={digit}
            x={i * 6.4 + (i === divider ? 0.3 : i > divider ? -3.4 : 0)}
          />
        ))}
      </svg>
    </span>
  )
}
