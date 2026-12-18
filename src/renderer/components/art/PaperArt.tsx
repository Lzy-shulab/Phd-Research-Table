import { memo, useId } from 'react'
import './paper-art.css'

export const ObservatoryMark = memo(function ObservatoryMark() {
  const id = useId()
  return <svg className="assistant-orbit" aria-hidden="true" viewBox="0 0 420 148" focusable="false">
    <defs>
      <linearGradient id={id+'-ray'} gradientTransform="rotate(30 .5 .5)">
        <stop stopColor="#10b9ef"/><stop offset=".48" stopColor="#2869fe"/><stop offset="1" stopColor="#9c68fc"/>
      </linearGradient>
      <radialGradient id={id+'-iris'} cx=".28" cy=".24" r=".83">
        <stop stopColor="#bcffff"/><stop offset=".38" stopColor="#22c1ff"/><stop offset=".71" stopColor="#3452ed"/><stop offset="1" stopColor="#a396ff"/>
      </radialGradient>
      <g id={id+'-wing'}>
        {Array.from({length:11},(_,i)=><path key={i} d={`M5 76C66 ${i*6+14} 122 ${146-i*5} 170 74`} opacity={.08+i*.023}/>)}
      </g>
    </defs>
    <g fill="none" stroke={'url(#'+id+'-ray)'}>
      <use href={'#'+id+'-wing'}/><use href={'#'+id+'-wing'} transform="translate(420 146) rotate(180)"/>
      <circle cx="210" cy="74" r="67" strokeDasharray="1 4" opacity=".42"/>
      <circle cx="210" cy="74" r="37" opacity=".29"/>
      <g className="orbital-lines">
        {Array.from({length:20},(_,i)=><ellipse key={i} cx="210" cy="74" rx="57" ry="24" strokeWidth={i%5===0?2:1.1}
          opacity={i%5===0?.94:.44} transform={`rotate(${i*9+18} 210 74)`}/>)}
      </g>
      <g className="orbital-points" fill={'url(#'+id+'-iris)'}>
        <circle cx="164" cy="51" r="6" stroke="var(--group-fill)" strokeWidth="2"/>
        <circle cx="259" cy="104" r="8" stroke="var(--group-fill)" strokeWidth="2"/>
        <circle cx="235" cy="12" r="4" stroke="none"/>
      </g>
    </g>
  </svg>
})
