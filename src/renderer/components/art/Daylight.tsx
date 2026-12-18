import { memo, useId } from 'react'
import { useClock } from '../../hooks/use-clock'
import './daylight.css'

// The position of the disc follows the local clock. This is a time-of-day
// illustration, independent of weather or location permissions.
export const Daylight = memo(function Daylight() {
  const now = useClock()
  const id = useId()
  const hours = now.getHours() + now.getMinutes() / 60
  const night = hours < 6 || hours >= 18
  const t = ((hours + 6) % 12) / 12
  const x = 210 + t * 194
  const y = 64 - Math.sin(t * Math.PI) * 39
  const phase = night ? 'night' : hours < 9 ? 'dawn' : hours < 16 ? 'day' : 'dusk'
  return <span className="daylight clock-scene" data-phase={phase} aria-hidden="true">
    <svg viewBox="0 0 640 116" preserveAspectRatio="xMidYMid meet" focusable="false">
      <defs>
        <linearGradient id={id+'-sky'} x2="0" y2="1">
          <stop stopColor="var(--high)" stopOpacity=".38"/>
          <stop offset=".32" stopColor="var(--high)"/><stop offset=".68" stopColor="var(--haze)"/><stop offset=".88" stopColor="var(--air)"/>
        </linearGradient>
        <radialGradient id={id+'-light'}>
          <stop stopColor="var(--disc)" stopOpacity=".42"/>
          <stop offset="1" stopColor="var(--disc)" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id={id+'-water'} x2="0" y2="1">
          <stop stopColor="var(--air)"/><stop offset=".28" stopColor="var(--haze)"/><stop offset="1" stopColor="var(--ridge)"/>
        </linearGradient>
        <linearGradient id={id+'-ridge'} x2=".12" y2="1">
          <stop stopColor="var(--ridge)"/><stop offset="1" stopColor="var(--air)"/>
        </linearGradient>
        <path id={id+'-pine'} d="M0 0 -3 9 -1.5 8 -5 16 -2.5 15 -6 23 -1 22 -1 26H1V22L6 23 2.5 15 5 16 1.5 8 3 9Z"/>
      </defs>
      <path d="M0 64C124 57 195 2 321 2S513 56 640 76V112H0Z" fill={'url(#'+id+'-sky)'}/>
      {night && <g fill="var(--disc)">
        <path stroke="var(--disc)" strokeWidth=".75" opacity=".38" fill="none" d="m154 50 20-8 11 2 10-9 14 1-6 9-15 3"/>
        {[[154,50],[174,42],[185,44],[195,35],[209,36],[203,45],[188,48],[226,28],[242,42],[287,16],[412,43],[392,22],[451,32],[501,56]].map(([cx,cy], i) =>
          <circle key={i} cx={cx} cy={cy} r={i%4 === 0 ? 1.35 : .94}/>)}
      </g>}
      <g fill="none" stroke="var(--fine)" strokeWidth="1">
        <path d="M167 90Q294 -46 454 96" strokeDasharray="2 7" opacity=".7"/>
        <path d="M137 87Q305 -75 499 94" opacity=".3"/>
        <path d="M257 24l-2-6m105 6 2-6M207 46l-4-5m205 3 4-5"/>
      </g>
      <g transform={`translate(${x},${y+3})`}>
        <g className="daylight-disc" fill="var(--disc)">
          <ellipse rx="80" ry="57" fill={'url(#'+id+'-light)'}/>
          <circle r="29" opacity=".09"/><circle r="22" opacity=".17"/>
          {night ? <path d="M4-16a16.5 16.5 0 1 0 11 24A15 15 0 0 1 4-16Z"/> : <circle r="15"/>}
        </g>
      </g>
      <g fill="#fff" opacity=".8">
        <path d="M206 28c4 0 5-1 5-5 0 4 1 5 5 5-4 0-5 1-5 5 0-4-1-5-5-5m231 5q5 0 5-6 0 6 5 6-5 0-5 6 0-6-5-6"/>
        <circle cx="374" cy="13" r="1.5"/><circle cx="407" cy="34" r="1.1"/><circle cx="273" cy="43" r="1"/>
      </g>
      <path fill="var(--far)" d="M0 78 63 54 88 63 131 43 170 68 202 54 245 73 265 68 282 72 317 58 331 60 366 42 399 54 417 72 484 57 492 58 518 42 580 54 640 62V116H0Z"/>
      <path fill="var(--air)" opacity=".9" d="M314 60l52-18 24 9-11-1-5 4-10-2-9 6 3-7-21 11-7-2-10 4zm182-4 22-14 18 4-13 1-6 5-3-3zM104 56l27-13 23 15-13-4-2 3-8-6-3 2-5-2zm74 8 24-10 17 8-14-3-4 2-3-3z"/>
      <path d="M366 42l-16 16-17 9 15-3-5 4 20-9 4-9 7 3zm-235 1 4 11-4-2-5 11-6-3-11 1Z" fill="var(--ridge)" opacity=".53"/>
      <path fill={'url(#'+id+'-ridge)'} d="M0 57 98 70 118 65 163 78 225 65 251 74 267 73 302 82 364 61 373 60 412 68 469 52 540 74 640 50V116H0Z"/>
      <path fill="var(--near)" opacity=".68" d="M0 66Q55 50 123 65L202 89 233 82 272 87 318 95Q360 77 415 86T544 74L640 62V116H0Z"/>
      <path fill={'url(#'+id+'-water)'} d="M202 90 395 89 382 97 367 108 350 114H249Z"/>
      <g fill="none" strokeLinecap="round" stroke="var(--air)" opacity=".74">
        <path d="M243 91h49m12 1h59m-45 2h14m-80 2h35m6 2h56m-43 4h26m-43 2h15m4 2h10"/>
        <path d="M162 57h25m18 7h16m9 0h7m21 2h34m30-13h17m-55 21h38m56-8h40m64-13h44" strokeDasharray="13 4 2 3"/>
      </g>
      <g fill="none" stroke="var(--air)" opacity=".72" strokeLinecap="round">
        <path d="M117 54h45m8 0h24m-8 4h31m56 15h63m-25-4h41m117-26h43m-67 5h35"/>
        <path strokeWidth="2" d="M92 75h65m78 12h42m67-9h49"/>
      </g>
      <g className="daylight-foreground" fill="var(--summit)">
        <path d="M0 91 66 77 109 87 141 81 171 84 222 105 275 106 300 112 354 104 384 93 406 90 431 76 458 74 506 86 544 69 575 75 640 72V116H0Z"/>
        <g transform="translate(445 63)">
          <path d="M-16 13V0H16V13ZM-16-2A16 16 0 0 1-6-16L-2-2ZM2-2-2-17Q15-17 16-2ZM-23 10H-16V14H-23Z"/>
          <path d="M-4-13 -10-26 -5-28 0-13Z"/>
          <path d="M-11 4H-4M4 4H11" fill="none" stroke="var(--disc)" strokeWidth="2"/>
        </g>
        <g transform="translate(179 71) scale(.7)"><use href={'#'+id+'-pine'}/><use href={'#'+id+'-pine'} x="11" y="4"/><use href={'#'+id+'-pine'} x="25" y="9"/></g>
        <g transform="translate(484 63) scale(.84)"><use href={'#'+id+'-pine'}/><use href={'#'+id+'-pine'} x="10" y="5"/><use href={'#'+id+'-pine'} x="23" y="3"/></g>
        <g transform="translate(418 77) scale(.48)"><use href={'#'+id+'-pine'}/><use href={'#'+id+'-pine'} x="-13" y="4"/><use href={'#'+id+'-pine'} x="-25" y="7"/></g>
        <g transform="translate(227 92) scale(.52)"><use href={'#'+id+'-pine'}/><use href={'#'+id+'-pine'} x="-13" y="-5"/><use href={'#'+id+'-pine'} x="-24" y="-7"/></g>
      </g>
      <g stroke="var(--haze)" strokeWidth=".8" fill="none" opacity=".57">
        <path d="M443 77q-8 6-25 8t-6 9q9 4-12 7t-18 10m59-32q-8 5-22 7t-6 7"/>
        <path d="M124 85q30-1 72 15t93 8m-168-20q30-1 72 15t93 8"/>
      </g>
    </svg>
  </span>
})
