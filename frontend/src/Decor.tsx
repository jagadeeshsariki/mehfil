// Original vector details shared by the invitation and the reception hall.
export function Bloom({className = 'bloom'}:{className?: string}) {
  return <svg className={className} viewBox="-24 -24 48 48" fill="none" stroke="currentColor" aria-hidden="true">
    {Array.from({length: 12}, (_, i) => <path key={i} transform={`rotate(${30*i})`}
      d="M0 -5 Q-8 -14 0 -22 Q8 -14 0 -5 Z" strokeWidth="1.25" />)}
    <circle r="5"/><circle r="2" fill="currentColor"/>
  </svg>
}

export function Rangoli() {
  return <svg viewBox="-104 -104 208 208" className="rangoli" fill="none" stroke="currentColor" aria-hidden="true">
    {[24,29,63,67,91].map(r => <circle key={r} r={r}/>)}
    {Array.from({length:24},(_,i) => <g key={i} transform={`rotate(${i*15})`}>
      <path d="M0 28 Q-15 42 0 61 Q15 42 0 28ZM0 35 Q-7 44 0 54 Q7 44 0 35Z"/>
      <path d="M0 66 Q-20 79 0 99 Q20 79 0 66Z M0 70 Q-11 81 0 90 Q11 81 0 70Z"/>
      <circle cy="78" r="2" fill="currentColor"/>
      <path d="M0 5 Q-5 15 0 24 Q5 15 0 5Z"/>
    </g>)}
  </svg>
}

export function Garland({span, depth}:{span:number, depth:number}) {
  const count = Math.max(3, Math.floor(span/14))
  return <g>
    <path d={`M0 0 Q${span/2} ${2*depth} ${span} 0`} fill="none" stroke="#caa46a" strokeWidth=".9"/>
    {Array.from({length:count}, (_,i)=>{
      const t=(i+.5)/count
      return <g key={i} transform={`translate(${t*span} ${4*t*(1-t)*depth+2})`}>
        <circle r="8" fill="url(#bulb)"/><circle r="1.8" fill="#ffe39a"/>
      </g>
    })}
  </g>
}

export function Flowers() {
  return <g>
    {Array.from({length:8},(_,i) => <path key={i} d="M0 0 Q-11 -13 0 -32 Q11 -13 0 0" transform={`rotate(${i*45})`}
      fill={i%2?'#608275':'#486958'} stroke="#b89b60" strokeWidth=".6"/>)}
    {[[0,0,10],[-13,8,6],[9,13,7],[12,-6,8],[-9,-11,7]].map(([x,y,r],i)=>
      <g key={i} transform={`translate(${x} ${y})`}>
        {Array.from({length:8},(_,j)=><circle key={j} transform={`rotate(${j*45})`} cy={r*.66} r={r*.46}
          fill={i%2?'#d6842e':'#b44752'}/>)}
        <circle r={r*.66} fill={i%2?'#f4ba54':'#e57b6a'}/><circle r={r*.32} fill="#ffd175"/>
      </g>)}
  </g>
}

type HallProps = { w:number, h:number, compact:boolean, mini:boolean }

export function Hall({w,h,compact,mini}:HallProps) {
  const half = w/2
  const carpet = compact?18:33
  const span = (half - 122) / (compact?1:3)
  return <svg viewBox={`0 0 ${w} ${h}`} className="hall" aria-hidden="true">
    <defs>
      <linearGradient id="walls" x2="0" y2="1">
        <stop stopColor="#463126"/><stop offset=".26" stopColor="#393122"/>
        <stop offset=".50" stopColor="#162e2c"/><stop offset=".71" stopColor="#142d30"/>
        <stop offset="1" stopColor="#14283d"/>
      </linearGradient>
      <radialGradient id="bulb"><stop stopColor="#ffe588"/><stop offset="1" stopColor="#f9b33a" stopOpacity="0"/></radialGradient>
      <radialGradient id="heat"><stop stopColor="#f68b25" stopOpacity=".47"/><stop offset="1" stopColor="#dc731f" stopOpacity="0"/></radialGradient>
      <linearGradient id="rug">
        <stop stopColor="#692238"/><stop offset=".5" stopColor="#8f3144"/><stop offset="1" stopColor="#692238"/>
      </linearGradient>
      <pattern id="tile" width="36" height="36" patternUnits="userSpaceOnUse">
        <path d="M0 18L18 0L36 18L18 36ZM15 18l3 -3 3 3 -3 3Z" stroke="#efd391" fill="none" opacity=".09" strokeWidth=".68"/>
      </pattern>
      <pattern id="runner" width="24" height="36" patternUnits="userSpaceOnUse" x={half-12}>
        <g stroke="#fece8e" fill="none" opacity=".45" strokeWidth=".8">
          <path d="M12 4 Q14 13 21 18 Q14 23 12 32 Q10 23 3 18 Q10 13 12 4ZM12 12L16 18L12 24L8 18Z"/>
          <circle cx="12" cy="18" r="1" fill="#fece8e"/>
        </g>
      </pattern>
    </defs>
    <rect width={w} height={h} fill="url(#walls)"/>
    <rect width={w} height={h} fill="url(#tile)"/>
    <rect x="11" y="11" width={w-22} height={h-22} rx="9" stroke="#cba668" opacity=".48" fill="none"/>
    <rect x={half-carpet} y="23" width={carpet*2} height={h-39} fill="url(#rug)" stroke="#cf9758" strokeWidth="1.6"/>
    <rect x={half-carpet+4} y="23" width={carpet*2-8} height={h-39} fill="url(#runner)" stroke="#edb579" strokeWidth=".85"/>
    {[false,true].map(flip=><g key={String(flip)} transform={flip?`translate(${w}) scale(-1 1)`:''}>
      {Array.from({length:compact?1:3},(_,i)=><g key={i} transform={`translate(${14+i*span} 7)`}>
        <Garland span={span} depth={i===1?31:25}/>
        <g transform={`translate(${span} 3)`}><path d="M0 0v22" stroke="#d4ab72"/><path d="M0 17l4 7 -4 9 -4 -9Z" fill="#fbc571"/></g>
      </g>)}
      {Array.from({length:mini?1:compact?4:2},(_,i)=> {
        const y = 80 + (i+.5)*(h-125)/(mini?2:compact?10:5)
        return <g className="heater" key={i} transform={`translate(${compact?14:24} ${y})`}>
          <ellipse rx="142" ry="95" fill="url(#heat)"/>
          <g transform={compact?'scale(.72)':''} stroke="#fcb45c">
            <circle r="14" fill="#603622"/><circle r="23" fill="url(#heat)"/>
            <path d="M0 -9 C1 -4 -10 0 -5 6 Q0 11 5 6 C9 1 5 -4 4 -5 Q5 0 2 0 Q3 -6 0 -9Z" fill="#ffad4c"/>
            <path d="M0 0 Q6 7 0 7 Q-5 7 0 0" fill="#ffeabd" stroke="none"/>
          </g>
        </g>
      })}
      <g transform="translate(13 11) scale(1.27)"><Flowers/></g>
      <g transform={`translate(13 ${h-11}) scale(1.12)`}><Flowers/></g>
      <path d={`M${half-77} ${h-11}h-40m-9 0h-36`} stroke="#dabc85" fill="none"/>
      <path d={`M${half-121} ${h-15}l4 4 -4 4 -4 -4Z`} fill="#dabc85"/>
    </g>)}
    <g transform={`translate(${half} 0)`}>
      <path d="M-113 0V40Q-113 49 -97 49Q-86 61 -64 57Q0 88 64 57Q86 61 97 49Q113 49 113 40V0" stroke="#deb269" strokeWidth="1.5" fill="#812c40"/>
      <path d="M-106 0V40Q-97 43 -93 43Q-83 55 -62 51Q0 81 62 51Q83 55 93 43Q97 43 106 40V0" stroke="#d9a558" fill="#6a2036"/>
      <path d="M-72 12H-11M11 12H72M-40 49H-8M8 49H40" stroke="#e7bb78" strokeWidth="1"/>
      <path d="M0 4L5 12L0 20L-5 12ZM0 45L3 49L0 53L-3 49Z" fill="#f5c379"/>
      <text y="39" textAnchor="middle" fontWeight="650" letterSpacing="4" fontSize="16" fill="#ffe8bb">STAGE</text>
      {[-1,1].map(side=><g key={side} transform={`translate(${side*104} 27) scale(.94)`}><Flowers/></g>)}
      <g transform={`translate(0 ${h-22})`}>
        <rect x="-74" y="-14" width="148" height="36" rx="5" fill="#152939" stroke="#c79960"/>
        <path d="M-56 6v-11l-5 5m5 -5 5 5M56 6v-11l-5 5m5 -5 5 5" stroke="#ebc382" strokeWidth="1.6" fill="none"/>
        <text y="6" textAnchor="middle" fontSize="13" fontWeight="600" fill="#f3dba8" letterSpacing="2.4">ENTRY</text>
      </g>
    </g>
  </svg>
}
